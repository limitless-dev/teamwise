import { NestFactory } from "@nestjs/core";
import {
  FastifyAdapter,
  type NestFastifyApplication,
} from "@nestjs/platform-fastify";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type {
  ConnectionCheckReport,
  JiraSource,
  Member,
  PeopleLookup,
  ProjectDetail,
  Repository,
  Settings,
  Team,
} from "@teamwise/contracts";
import { DEFAULT_SETTINGS, STANDARD_FLOW } from "@teamwise/contracts";

import { AppModule } from "../src/app.module";
import { ApiExceptionFilter } from "../src/common/api-exception.filter";
import { loadConfig } from "../src/config/config";
import { PrismaService } from "../src/shared/prisma/prisma.service";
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
  let board: JiraSource;
  let ghost: JiraSource;

  // The simulator is never out of reach, so the rows a save leaves behind
  // when Jira or GitLab could not answer are put in that state directly.
  const savedUnchecked = {
    board: () =>
      app.get(PrismaService).jiraSource.update({
        where: { id: board.id },
        data: { name: board.externalId, verifiedAt: null },
      }),
    backend: () =>
      app.get(PrismaService).repository.update({
        where: { id: backend.id },
        data: {
          gitlabProjectId: null,
          webUrl: null,
          defaultBranch: null,
          verifiedAt: null,
        },
      }),
  };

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

    const added = await call<JiraSource>(
      "POST",
      `/projects/${project.id}/jira-sources`,
      { kind: "BOARD", externalId: "12" }
    );
    expect(added.body).toMatchObject({ name: "Atlas Scrum" });
    board = added.body;
  });

  it("refuses a Jira Source that Jira does not know, unless told to save it anyway", async () => {
    const refused = await call<{ code: string }>(
      "POST",
      `/projects/${project.id}/jira-sources`,
      { kind: "PROJECT", externalId: "GHOST" }
    );
    expect(refused.status).toBe(422);
    expect(refused.body.code).toBe("not_found_remotely");

    const forced = await call<JiraSource>(
      "POST",
      `/projects/${project.id}/jira-sources`,
      { kind: "PROJECT", externalId: "GHOST", allowUnverified: true }
    );
    expect(forced.status).toBe(201);
    expect(forced.body).toMatchObject({ name: "GHOST", verifiedAt: null });
    ghost = forced.body;
  });

  it("confirms a Jira Source saved unchecked when asked to check it again, and says why when it still cannot", async () => {
    await savedUnchecked.board();

    const checked = await call<JiraSource>(
      "POST",
      `/jira-sources/${board.id}/check`
    );
    expect(checked.status).toBe(200);
    expect(checked.body.name).toBe("Atlas Scrum");
    expect(checked.body.verifiedAt).not.toBeNull();

    const still = await call<{ code: string; message: string }>(
      "POST",
      `/jira-sources/${ghost.id}/check`
    );
    expect(still.status).toBe(422);
    expect(still.body.code).toBe("not_found_remotely");
    const sources = (
      await call<ProjectDetail>("GET", `/projects/${project.id}`)
    ).body.jiraSources;
    expect(sources.find((s) => s.id === ghost.id)!.verifiedAt).toBeNull();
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

  it("fills in what GitLab knows about a Repository saved unchecked when asked to check it again", async () => {
    await savedUnchecked.backend();

    const checked = await call<Repository>(
      "POST",
      `/repositories/${backend.id}/check`
    );
    expect(checked.status).toBe(200);
    expect(checked.body).toMatchObject({
      gitlabProjectId: 101,
      defaultBranch: "master",
      webUrl: backend.webUrl,
    });
    expect(checked.body.verifiedAt).not.toBeNull();
  });

  it("sets up Environments and Deployment Paths in one step", async () => {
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
    expect(response.body.deploymentPaths).toHaveLength(5);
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
        deploymentPaths: [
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
    expect(response.body.deploymentPaths).toHaveLength(4);
    const ids = new Set(response.body.environments.map((e) => e.id));
    for (const path of response.body.deploymentPaths) {
      expect(ids.has(path.sourceEnvironmentId)).toBe(true);
      expect(ids.has(path.targetEnvironmentId)).toBe(true);
    }
  });

  it("refuses a flow whose paths name unknown Environments", async () => {
    const response = await call("PUT", `/repositories/${backend.id}/flow`, {
      environments: [{ name: "develop", branch: "develop" }],
      deploymentPaths: [{ source: "develop", target: "nowhere" }],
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
    expect(created.body).toMatchObject({
      gitlabUsername: null,
      teams: [],
      // Nobody has said what she works on yet.
      disciplines: [],
    });
    nora = created.body;

    const both = await call<Member>("PATCH", `/members/${nora.id}`, {
      displayName: "Nora Haddad",
      jiraUsername: "nora.dev",
      disciplines: ["backend", "frontend", "backend"],
    });
    expect(both.body.disciplines).toEqual(["frontend", "backend"]);
    const unknown = await call("PATCH", `/members/${nora.id}`, {
      displayName: "Nora Haddad",
      jiraUsername: "nora.dev",
      disciplines: ["wizardry"],
    });
    expect(unknown.status).toBe(422);

    const clash = await call<{ message: string }>("POST", "/members", {
      displayName: "Someone Else",
      jiraUsername: "nora.dev",
    });
    expect(clash.status).toBe(409);
    expect(clash.body.message).toContain("Nora Haddad");
  });

  it("searches Jira and GitLab for people to add, and serves their avatars", async () => {
    const found = await call<PeopleLookup>(
      "GET",
      "/lookups/people?search=yusuf"
    );
    expect(found.body.problems).toEqual([]);
    expect(found.body.people).toEqual([
      {
        displayName: "Yusuf Kaya",
        jira: {
          username: "yusuf.kaya",
          displayName: "Yusuf Kaya",
          hasAvatar: true,
        },
        gitlab: {
          username: "ykaya",
          displayName: "Yusuf Kaya",
          hasAvatar: true,
        },
      },
    ]);

    const avatar = await fetch(`${base}/avatars/gitlab/ykaya`);
    expect(avatar.status).toBe(200);
    expect(avatar.headers.get("content-type")).toBe("image/png");
    expect(avatar.headers.get("cache-control")).toBe("private, max-age=3600");
    expect((await avatar.arrayBuffer()).byteLength).toBeGreaterThan(100);

    // Lina has no avatar in GitLab; the screen then shows her initials.
    const none = await call<{ code: string }>("GET", "/avatars/gitlab/lina.qa");
    expect(none.status).toBe(404);
    expect(none.body.code).toBe("no_avatar");
    expect((await call("GET", "/avatars/elsewhere/lina.qa")).status).toBe(404);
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
      thresholds: {
        ...DEFAULT_SETTINGS.thresholds,
        staleMergeRequestDays: 5,
        stalledIssueDays: 2,
      },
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

  it("confirms what the connection check could read, and leaves the rest not confirmed", async () => {
    await savedUnchecked.board();
    await savedUnchecked.backend();

    await call("POST", "/connection-check/run");

    const after = (await call<ProjectDetail>("GET", `/projects/${project.id}`))
      .body;
    const source = (id: string) => after.jiraSources.find((s) => s.id === id)!;
    expect(source(board.id).name).toBe("Atlas Scrum");
    expect(source(board.id).verifiedAt).not.toBeNull();
    expect(source(ghost.id).verifiedAt).toBeNull();
    expect(after.repositories.find((r) => r.id === backend.id)).toMatchObject({
      gitlabProjectId: 101,
      defaultBranch: "master",
    });
    expect(
      after.repositories.find((r) => r.id === backend.id)!.verifiedAt
    ).not.toBeNull();
  });

  it("deletes a Project together with everything attached to it", async () => {
    expect((await call("DELETE", `/projects/${project.id}`)).status).toBe(204);
    expect((await call("GET", `/projects/${project.id}`)).status).toBe(404);
    expect((await call<unknown[]>("GET", "/projects")).body).toEqual([]);
  });
});
