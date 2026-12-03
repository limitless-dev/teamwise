import { NestFactory } from "@nestjs/core";
import {
  FastifyAdapter,
  type NestFastifyApplication,
} from "@nestjs/platform-fastify";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type {
  ConnectionCheckReport,
  Member,
  ProjectDetail,
  Repository,
  Settings,
  Team,
} from "@teamwise/contracts";
import { DEFAULT_SETTINGS, STANDARD_FLOW } from "@teamwise/contracts";

import { AppModule } from "../src/app.module";
import { ApiExceptionFilter } from "../src/common/api-exception.filter";
import { loadConfig } from "../src/config/config";
import { TEST_DATABASE_URL, TEST_PORT } from "./test-env";

/**
 * The whole backend in simulated mode against a real Postgres: HTTP in, rows
 * out, with Jira and GitLab answered by the built-in simulator.
 */
describe("Settings API", () => {
  let app: NestFastifyApplication;
  const base = `http://127.0.0.1:${TEST_PORT}/api/v1`;

  async function call<T>(method: string, path: string, body?: unknown) {
    const response = await fetch(`${base}${path}`, {
      method,
      headers: body === undefined ? {} : { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    return {
      status: response.status,
      body: (text ? JSON.parse(text) : null) as T,
    };
  }

  beforeAll(async () => {
    const config = loadConfig({
      ...process.env,
      NODE_ENV: "test",
      APP_PORT: String(TEST_PORT),
      DATABASE_URL: TEST_DATABASE_URL,
      INTEGRATION_MODE: "simulated",
      // Nothing is collected in the background; a test asks when it wants it.
      POLLING_ENABLED: "false",
    });
    app = await NestFactory.create<NestFastifyApplication>(
      AppModule.register(config),
      new FastifyAdapter(),
      { logger: false }
    );
    app.useGlobalFilters(new ApiExceptionFilter());
    await app.listen(TEST_PORT, "127.0.0.1");
  });

  afterAll(async () => {
    await app?.close();
  });

  let project: ProjectDetail;
  let backend: Repository;

  it("creates a Project and refuses a second one with the same name", async () => {
    const created = await call<ProjectDetail>("POST", "/projects", {
      name: "  Atlas  ",
      description: "",
    });
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({ name: "Atlas", description: null });
    project = created.body;

    const duplicate = await call("POST", "/projects", { name: "Atlas" });
    expect(duplicate.status).toBe(409);
  });

  it("rejects an invalid body with the fields that are wrong", async () => {
    const response = await call<{ issues: Array<{ path: string }> }>(
      "POST",
      "/projects",
      { name: "   " }
    );

    expect(response.status).toBe(422);
    expect(response.body.issues).toEqual([
      expect.objectContaining({ path: "name" }),
    ]);
  });

  it("adds Jira Sources, taking their names from Jira", async () => {
    const byKey = await call("POST", `/projects/${project.id}/jira-sources`, {
      kind: "PROJECT",
      externalId: "atlas",
    });
    expect(byKey.body).toMatchObject({
      kind: "PROJECT",
      externalId: "ATLAS",
      name: "Atlas Platform",
    });

    const board = await call("POST", `/projects/${project.id}/jira-sources`, {
      kind: "BOARD",
      externalId: "12",
    });
    expect(board.body).toMatchObject({ name: "Atlas Scrum" });
  });

  it("refuses a Jira Source that Jira does not know, unless told to save it anyway", async () => {
    const refused = await call<{ code: string }>(
      "POST",
      `/projects/${project.id}/jira-sources`,
      { kind: "PROJECT", externalId: "GHOST" }
    );
    expect(refused.status).toBe(422);
    expect(refused.body.code).toBe("not_found_remotely");

    const forced = await call("POST", `/projects/${project.id}/jira-sources`, {
      kind: "PROJECT",
      externalId: "GHOST",
      allowUnverified: true,
    });
    expect(forced.status).toBe(201);
    expect(forced.body).toMatchObject({ name: "GHOST", verifiedAt: null });
  });

  it("adds a Repository with what GitLab knows about it and the default coverage branch", async () => {
    const response = await call<Repository>(
      "POST",
      `/projects/${project.id}/repositories`,
      { gitlabPath: "atlas/backend" }
    );

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      gitlabPath: "atlas/backend",
      gitlabProjectId: 101,
      name: "backend",
      defaultBranch: "master",
      coverageBranch: "develop",
      environments: [],
    });
    expect(response.body.verifiedAt).not.toBeNull();
    backend = response.body;
  });

  it("sets up Environments and Promotion Paths in one step", async () => {
    const response = await call<Repository>(
      "PUT",
      `/repositories/${backend.id}/flow`,
      STANDARD_FLOW
    );

    expect(response.status).toBe(200);
    expect(response.body.environments.map((e) => e.name)).toEqual([
      "develop",
      "test",
      "poc",
      "stage",
      "master",
      "preprod",
    ]);
    expect(
      response.body.environments.filter((e) => e.isProduction)
    ).toHaveLength(1);
    expect(response.body.promotionPaths).toHaveLength(5);
    backend = response.body;
  });

  it("keeps an Environment's identity when its branch changes, and drops paths of a removed one", async () => {
    const idOf = (name: string) =>
      backend.environments.find((e) => e.name === name)!.id;
    const developId = idOf("develop");
    const pocId = idOf("poc");

    const response = await call<Repository>(
      "PUT",
      `/repositories/${backend.id}/flow`,
      {
        environments: [
          { name: "develop", branch: "dev" },
          { name: "test", branch: "test" },
          { name: "stage", branch: "stage" },
          { name: "master", branch: "master", isProduction: true },
        ],
        promotionPaths: [
          { source: "develop", target: "test" },
          { source: "test", target: "stage" },
          { source: "stage", target: "master" },
          { source: "master", target: "develop" },
        ],
      }
    );

    const develop = response.body.environments.find(
      (e) => e.name === "develop"
    )!;
    expect(develop).toMatchObject({
      id: developId,
      branch: "dev",
      position: 0,
    });
    expect(response.body.environments.some((e) => e.id === pocId)).toBe(false);
    expect(response.body.promotionPaths).toHaveLength(4);
    const ids = new Set(response.body.environments.map((e) => e.id));
    for (const path of response.body.promotionPaths) {
      expect(ids.has(path.sourceEnvironmentId)).toBe(true);
      expect(ids.has(path.targetEnvironmentId)).toBe(true);
    }
  });

  it("refuses a flow whose paths name unknown Environments", async () => {
    const response = await call("PUT", `/repositories/${backend.id}/flow`, {
      environments: [{ name: "develop", branch: "develop" }],
      promotionPaths: [{ source: "develop", target: "nowhere" }],
    });

    expect(response.status).toBe(422);
  });

  let nora: Member;
  let team: Team;

  it("creates Members and refuses a username that someone already has", async () => {
    const created = await call<Member>("POST", "/members", {
      displayName: "Nora Haddad",
      jiraUsername: "nora.dev",
      gitlabUsername: "",
    });
    expect(created.body).toMatchObject({ gitlabUsername: null, teams: [] });
    nora = created.body;

    const clash = await call<{ message: string }>("POST", "/members", {
      displayName: "Someone Else",
      jiraUsername: "nora.dev",
    });
    expect(clash.status).toBe(409);
    expect(clash.body.message).toContain("Nora Haddad");
  });

  it("puts Members in a Team and shows the Team on the Member", async () => {
    const created = await call<Team>("POST", `/projects/${project.id}/teams`, {
      name: "Backend",
      memberIds: [nora.id],
    });
    expect(created.body.memberIds).toEqual([nora.id]);
    team = created.body;

    const members = await call<Member[]>("GET", "/members");
    expect(members.body[0]!.teams).toEqual([
      expect.objectContaining({ name: "Backend", projectName: "Atlas" }),
    ]);
  });

  it("removes a deleted Member from their Teams", async () => {
    expect((await call("DELETE", `/members/${nora.id}`)).status).toBe(204);

    const detail = await call<ProjectDetail>("GET", `/projects/${project.id}`);
    expect(detail.body.teams.find((t) => t.id === team.id)!.memberIds).toEqual(
      []
    );
  });

  it("serves default settings, stores overrides and resets them", async () => {
    expect((await call<Settings>("GET", "/settings")).body).toEqual(
      DEFAULT_SETTINGS
    );

    const changed: Settings = {
      ...DEFAULT_SETTINGS,
      polling: { ...DEFAULT_SETTINGS.polling, attention: 30 },
      thresholds: { staleMergeRequestDays: 5, stalledIssueDays: 2 },
    };
    expect((await call("PUT", "/settings", changed)).status).toBe(200);
    expect((await call<Settings>("GET", "/settings")).body).toEqual(changed);

    const tooFast = await call("PUT", "/settings", {
      ...changed,
      polling: { ...changed.polling, attention: 5 },
    });
    expect(tooFast.status).toBe(422);

    await call("DELETE", "/settings");
    expect((await call<Settings>("GET", "/settings")).body).toEqual(
      DEFAULT_SETTINGS
    );
  });

  it("runs the connection check over what is configured and remembers the report", async () => {
    expect(
      (await call<{ report: unknown }>("GET", "/connection-check/latest")).body
        .report
    ).toBeNull();

    const run = await call<ConnectionCheckReport>(
      "POST",
      "/connection-check/run"
    );
    expect(run.status).toBe(200);
    expect(run.body.mode).toBe("simulated");
    expect(run.body.totals.fail).toBe(1); // the Jira Source saved unverified
    const ids = run.body.results.map((result) => result.id);
    expect(ids).toContain("infrastructure.database");
    expect(ids).toContain(`gitlab.repository.${backend.id}.gaps`);

    const latest = await call<{ report: ConnectionCheckReport }>(
      "GET",
      "/connection-check/latest"
    );
    expect(latest.body.report.id).toBe(run.body.id);
  });

  it("deletes a Project together with everything attached to it", async () => {
    expect((await call("DELETE", `/projects/${project.id}`)).status).toBe(204);
    expect((await call("GET", `/projects/${project.id}`)).status).toBe(404);
    expect((await call<unknown[]>("GET", "/projects")).body).toEqual([]);
  });
});
