import {
  FastifyAdapter,
  type NestFastifyApplication,
} from "@nestjs/platform-fastify";
import { Test } from "@nestjs/testing";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { ConnectionCheckResult } from "@teamwise/contracts";

import { SIMULATOR_TOKENS, simulatorBaseUrls } from "../../config/config";
import { GitlabClient } from "../../integrations/gitlab/gitlab.client";
import { JiraClient } from "../../integrations/jira/jira.client";
import { LlmClient } from "../../integrations/llm/llm.client";
import { SimulatorModule } from "../../simulator/simulator.module";
import {
  ConnectionCheckRunner,
  type CheckRunnerDeps,
  type CheckTargets,
} from "./connection-check.runner";

/**
 * The runner and the three clients are exercised over real HTTP against the
 * built-in simulator, so headers, URLs, paging parameters and response
 * parsing are all part of what is tested.
 */
describe("ConnectionCheckRunner against the simulator", () => {
  let app: NestFastifyApplication;
  let urls: ReturnType<typeof simulatorBaseUrls>;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [SimulatorModule],
    }).compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(
      new FastifyAdapter()
    );
    await app.listen(0, "127.0.0.1");
    urls = simulatorBaseUrls(
      (await app.getUrl()).replace("[::1]", "127.0.0.1")
    );
  });

  afterAll(async () => {
    await app.close();
  });

  const timeoutMs = 5000;
  const ok = async () => undefined;

  function runner(overrides: Partial<CheckRunnerDeps> = {}) {
    return new ConnectionCheckRunner({
      mode: "simulated",
      jira: new JiraClient({
        baseUrl: urls.jira,
        token: SIMULATOR_TOKENS.jira,
        timeoutMs,
      }),
      gitlab: new GitlabClient({
        baseUrl: urls.gitlab,
        token: SIMULATOR_TOKENS.gitlab,
        timeoutMs,
      }),
      llm: new LlmClient({
        baseUrl: urls.llm,
        token: SIMULATOR_TOKENS.llm,
        timeoutMs,
      }),
      llmDefaultModel: "glm-5.3",
      probes: { database: ok, redis: ok },
      ...overrides,
    });
  }

  const flow = (branches: string[]) =>
    branches.map((branch) => ({ name: branch, branch }));
  const path = (source: string, target: string) => ({
    source: { name: source, branch: source },
    target: { name: target, branch: target },
  });

  const targets: CheckTargets = {
    jiraSources: [
      {
        id: "js-1",
        kind: "PROJECT",
        externalId: "ATLAS",
        name: "Atlas Platform",
        projectName: "Atlas",
      },
      {
        id: "js-2",
        kind: "BOARD",
        externalId: "12",
        name: "Atlas Scrum",
        projectName: "Atlas",
      },
      {
        id: "js-3",
        kind: "BOARD",
        externalId: "15",
        name: "Nova Kanban",
        projectName: "Nova",
      },
      {
        id: "js-4",
        kind: "PROJECT",
        externalId: "GONE",
        name: "GONE",
        projectName: "Nova",
      },
    ],
    repositories: [
      {
        id: "r-1",
        name: "backend",
        gitlabPath: "atlas/backend",
        gitlabProjectId: 101,
        coverageBranch: "develop",
        projectName: "Atlas",
        environments: flow(["develop", "test", "stage", "master", "preprod"]),
        promotionPaths: [path("develop", "test"), path("preprod", "master")],
      },
      {
        id: "r-2",
        name: "mobile-api",
        gitlabPath: "nova/mobile-api",
        gitlabProjectId: null,
        coverageBranch: "develop",
        projectName: "Nova",
        environments: flow(["develop", "stage", "master"]),
        promotionPaths: [path("develop", "stage"), path("develop", "master")],
      },
      {
        id: "r-3",
        name: "ghost",
        gitlabPath: "atlas/ghost",
        gitlabProjectId: null,
        coverageBranch: "develop",
        projectName: "Atlas",
        environments: [],
        promotionPaths: [],
      },
    ],
  };

  const byId = (results: ConnectionCheckResult[]) =>
    new Map(results.map((result) => [result.id, result]));

  it("reads one sample of everything and reports each as its own row", async () => {
    const results = byId(await runner().run(targets));

    for (const id of [
      "infrastructure.database",
      "infrastructure.redis",
      "jira.auth",
      "jira.server",
      "jira.search",
      "jira.mentions",
      "jira.agile",
      "gitlab.auth",
      "gitlab.version",
      "gitlab.todos",
      "gitlab.reviews",
      "gitlab.events",
      "llm.models",
    ]) {
      expect(results.get(id), id).toMatchObject({ status: "pass" });
    }

    expect(results.get("jira.auth")!.summary).toContain("lead.sim");
    expect(results.get("jira.auth")!.endpoint).toBe("GET /rest/api/2/myself");
    expect(results.get("jira.mentions")!.summary).toContain("real mention");
    expect(results.get("gitlab.reviews")!.summary).toContain("2 open");
  });

  it("checks each configured Jira Source and says when one is missing or has no sprints", async () => {
    const results = byId(await runner().run(targets));

    expect(results.get("jira.source.js-1")).toMatchObject({
      status: "pass",
      subject: { type: "jiraSource", projectName: "Atlas" },
    });
    expect(results.get("jira.source.js-2")!.summary).toContain(
      "active: Atlas Sprint 42"
    );
    expect(results.get("jira.source.js-3")).toMatchObject({ status: "warn" });
    expect(results.get("jira.source.js-3")!.summary).toContain("kanban");
    expect(results.get("jira.source.js-4")).toMatchObject({
      status: "fail",
      failureKind: "not_found",
      httpStatus: 404,
    });
  });

  it("counts the commits waiting on each Promotion Path, in the direction of the path", async () => {
    const results = byId(await runner().run(targets));
    const gaps = results.get("gitlab.repository.r-1.gaps")!;

    expect(gaps.status).toBe("pass");
    // develop is 5 commits ahead of test; preprod holds 1 hotfix master lacks.
    expect(gaps.detail).toContain("develop → test: 5 commits waiting");
    expect(gaps.detail).toContain("preprod → master: 1 commit waiting");
  });

  it("reports coverage, tags and vulnerabilities per Repository", async () => {
    const results = byId(await runner().run(targets));

    expect(results.get("gitlab.repository.r-1.coverage")!.summary).toContain(
      "coverage 84.2%"
    );
    expect(results.get("gitlab.repository.r-1.releases")!.summary).toContain(
      'newest "v2.3.1"'
    );
    expect(results.get("gitlab.repository.r-1.vulnerabilities")).toMatchObject({
      status: "pass",
    });
    expect(
      results.get("gitlab.repository.r-1.vulnerabilities")!.summary
    ).toContain("4 found");
  });

  it("checks the reads the later screens depend on: fields, lookups, sprint contents, Merge Requests and Release contents", async () => {
    const results = byId(await runner().run(targets));

    expect(results.get("jira.fields")).toMatchObject({ status: "pass" });
    expect(results.get("jira.fields")!.summary).toContain("customfield_10106");
    // The simulator, like real Jira, rejects a lookup that names an unknown
    // key and says which one it was.
    expect(results.get("jira.issue-lookup")).toMatchObject({ status: "pass" });
    expect(results.get("jira.issue-lookup")!.summary).toContain(
      "names an unknown key"
    );
    expect(results.get("jira.transitions")!.summary).toContain("can move to");

    expect(results.get("jira.source.js-2.work")!.summary).toContain(
      "Atlas Sprint 42 holds 7 issues"
    );
    expect(results.get("jira.source.js-3.work")!.summary).toContain(
      "has no sprints; its 2 open issues"
    );
    expect(results.get("jira.source.js-4.work")).toMatchObject({
      status: "skipped",
    });

    expect(results.get("gitlab.token")).toMatchObject({ status: "pass" });
    expect(
      results.get("gitlab.repository.r-1.merge-requests")!.summary
    ).toMatch(/2 open, 3 merged .* its changed files/);
    expect(results.get("gitlab.repository.r-1.releases")!.summary).toContain(
      'holds 4 commits since "v2.3.0"'
    );
  });

  it("asks the model a question and offers it a tool", async () => {
    const results = byId(
      await runner().run({ jiraSources: [], repositories: [] })
    );

    expect(results.get("llm.chat")).toMatchObject({ status: "pass" });
    expect(results.get("llm.tools")!.summary).toContain(
      "asked to call count_open_merge_requests"
    );
  });

  it("warns, without failing, about Environments whose branch the Repository lacks", async () => {
    const results = byId(await runner().run(targets));

    const environments = results.get("gitlab.repository.r-2.environments")!;
    expect(environments.status).toBe("warn");
    expect(environments.summary).toContain("2 of 3");
    expect(environments.detail).toContain('stage (branch "stage")');

    const gaps = results.get("gitlab.repository.r-2.gaps")!;
    expect(gaps.status).toBe("warn");
    expect(gaps.summary).toContain("1 of 2");

    expect(results.get("gitlab.repository.r-2.coverage")).toMatchObject({
      status: "warn",
    });
  });

  it("skips a Repository's other checks when the Repository itself cannot be read", async () => {
    const results = byId(await runner().run(targets));

    expect(results.get("gitlab.repository.r-3.project")).toMatchObject({
      status: "fail",
      failureKind: "not_found",
    });
    for (const check of [
      "environments",
      "gaps",
      "coverage",
      "releases",
      "vulnerabilities",
    ]) {
      expect(
        results.get(`gitlab.repository.r-3.${check}`),
        check
      ).toMatchObject({
        status: "skipped",
      });
    }
  });

  it("fails sign-in on a bad token, explains what to do, and skips what depends on it", async () => {
    const results = byId(
      await runner({
        gitlab: new GitlabClient({
          baseUrl: urls.gitlab,
          token: "wrong",
          timeoutMs,
        }),
      }).run(targets)
    );

    const auth = results.get("gitlab.auth")!;
    expect(auth).toMatchObject({
      status: "fail",
      failureKind: "unauthorized",
      httpStatus: 401,
    });
    expect(auth.hint).toContain("read_api");
    expect(results.get("gitlab.todos")).toMatchObject({ status: "skipped" });
    expect(results.get("gitlab.repository.r-1.project")).toMatchObject({
      status: "skipped",
    });
    // Jira is unaffected.
    expect(results.get("jira.auth")).toMatchObject({ status: "pass" });
  });

  it("reports an unreachable system as unreachable", async () => {
    const results = byId(
      await runner({
        jira: new JiraClient({
          baseUrl: "http://127.0.0.1:1",
          token: "t",
          timeoutMs,
        }),
      }).run({ jiraSources: [], repositories: [] })
    );

    expect(results.get("jira.auth")).toMatchObject({
      status: "fail",
      failureKind: "unreachable",
    });
    expect(results.get("jira.search")).toMatchObject({ status: "skipped" });
  });

  it("treats a missing LLM gateway as switched off, not as a failure", async () => {
    const results = byId(
      await runner({
        llm: new LlmClient({ baseUrl: null, token: null, timeoutMs }),
      }).run({ jiraSources: [], repositories: [] })
    );

    expect(results.get("llm.models")).toMatchObject({
      status: "skipped",
      failureKind: "not_configured",
    });
    expect(results.get("llm.models")!.summary).toContain("AI is off");
  });

  it("warns when the default model is not one the gateway offers", async () => {
    const results = byId(
      await runner({ llmDefaultModel: "gpt-unknown" }).run({
        jiraSources: [],
        repositories: [],
      })
    );

    expect(results.get("llm.models")).toMatchObject({ status: "warn" });
  });

  it("reports a store that is down without stopping the other checks", async () => {
    const results = byId(
      await runner({
        probes: {
          database: ok,
          redis: async () => {
            throw new Error("connect ECONNREFUSED 127.0.0.1:36379");
          },
        },
      }).run({ jiraSources: [], repositories: [] })
    );

    expect(results.get("infrastructure.redis")).toMatchObject({
      status: "fail",
    });
    expect(results.get("infrastructure.redis")!.summary).toContain(
      "ECONNREFUSED"
    );
    expect(results.get("infrastructure.database")).toMatchObject({
      status: "pass",
    });
    expect(results.get("gitlab.auth")).toMatchObject({ status: "pass" });
  });
});
