import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  FastifyAdapter,
  type NestFastifyApplication,
} from "@nestjs/platform-fastify";
import { Test } from "@nestjs/testing";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { ConnectionCheckResult } from "@teamwise/contracts";

import { SIMULATOR_TOKENS, simulatorBaseUrls } from "../../config/config";
import { RepositoryClones } from "../../integrations/git/repository-clones";
import { GitlabClient } from "../../integrations/gitlab/gitlab.client";
import { JiraClient } from "../../integrations/jira/jira.client";
import { LlmClient } from "../../integrations/llm/llm.client";
import { SimulatorModule } from "../../simulator/simulator.module";
import {
  ConnectionCheckRunner,
  type CheckRunnerDeps,
  type CheckTargets,
  type ConfirmedTarget,
} from "./connection-check.runner";

/**
 * The runner and the three clients are exercised over real HTTP against the
 * built-in simulator, so headers, URLs, paging parameters and response
 * parsing are all part of what is tested.
 */
describe("ConnectionCheckRunner against the simulator", () => {
  let app: NestFastifyApplication;
  let urls: ReturnType<typeof simulatorBaseUrls>;
  let dataDir: string;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [SimulatorModule],
    }).compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(
      new FastifyAdapter()
    );
    await app.listen(0, "127.0.0.1");
    dataDir = await mkdtemp(join(tmpdir(), "teamwise-check-"));
    urls = simulatorBaseUrls(
      (await app.getUrl()).replace("[::1]", "127.0.0.1")
    );
  });

  afterAll(async () => {
    await app.close();
    await rm(dataDir, { recursive: true, force: true });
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
      clones: new RepositoryClones({
        baseUrl: urls.gitlab,
        token: SIMULATOR_TOKENS.gitlab,
        dataDir,
        mode: "simulated",
      }),
      llm: new LlmClient({
        baseUrl: urls.llm,
        token: SIMULATOR_TOKENS.llm,
        timeoutMs,
      }),
      llmDefaultModel: "glm-5.3",
      probes: { database: ok, redis: ok },
      onConfirmed: () => undefined,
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
        deploymentPaths: [path("develop", "test"), path("preprod", "master")],
      },
      {
        id: "r-2",
        name: "mobile-api",
        gitlabPath: "nova/mobile-api",
        gitlabProjectId: null,
        coverageBranch: "develop",
        projectName: "Nova",
        environments: flow(["develop", "stage", "master"]),
        deploymentPaths: [path("develop", "stage"), path("develop", "master")],
      },
      {
        id: "r-3",
        name: "ghost",
        gitlabPath: "atlas/ghost",
        gitlabProjectId: null,
        coverageBranch: "develop",
        projectName: "Atlas",
        environments: [],
        deploymentPaths: [],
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
      "jira.people",
      "jira.avatar",
      "jira.search",
      "jira.mentions",
      "jira.agile",
      "gitlab.auth",
      "gitlab.version",
      "gitlab.people",
      "gitlab.avatar",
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
    expect(results.get("jira.people")!.endpoint).toBe(
      "GET /rest/api/2/user/search?username=lead.sim&maxResults=10"
    );
    expect(results.get("gitlab.avatar")).toMatchObject({
      summary: "Your avatar is readable (image/png, 1 KB).",
      endpoint: "GET /uploads/-/system/user/avatar/7/avatar.png",
      httpStatus: 200,
    });
  });

  it("warns, without failing, when avatars are kept where teamwise does not read or cannot be read", async () => {
    // The same simulator under another host name: the avatar addresses it
    // gives then point away from the configured base URL.
    const alias = urls.gitlab.replace("127.0.0.1", "gitlab.test");
    const results = byId(
      await runner({
        gitlab: new GitlabClient({
          baseUrl: alias,
          token: SIMULATOR_TOKENS.gitlab,
          timeoutMs,
          fetch: (input, init) =>
            fetch(String(input).replace("gitlab.test", "127.0.0.1"), init),
        }),
        // Jira hands the address over, then refuses the avatar itself.
        jira: new JiraClient({
          baseUrl: urls.jira,
          token: SIMULATOR_TOKENS.jira,
          timeoutMs,
          fetch: (input, init) =>
            String(input).includes("/secure/useravatar")
              ? Promise.resolve(
                  new Response(null, {
                    status: 302,
                    headers: { location: "/login.jsp" },
                  })
                )
              : fetch(input, init),
        }),
      }).run({ jiraSources: [], repositories: [] })
    );

    const gitlab = results.get("gitlab.avatar")!;
    expect(gitlab.status).toBe("warn");
    expect(gitlab.summary).toContain("which teamwise does not read");
    expect(gitlab.hint).toContain("GITLAB_BASE_URL");

    const jira = results.get("jira.avatar")!;
    expect(jira).toMatchObject({ status: "warn", httpStatus: 302 });
    expect(jira.summary).toContain("Initials are shown instead.");
    expect(jira.detail).toBe("Redirected to /login.jsp");
    expect(jira.endpoint).toContain("GET /secure/useravatar?ownerId=");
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

  it("tells which Jira Sources and Repositories answered, with what they are called there", async () => {
    const confirmed: ConfirmedTarget[] = [];
    await runner({ onConfirmed: (target) => confirmed.push(target) }).run(
      targets
    );

    const jira = confirmed.filter((target) => target.type === "jiraSource");
    // A kanban board has no sprints, but Jira did confirm it; GONE is unknown.
    expect(jira).toEqual([
      { type: "jiraSource", id: "js-1", name: "Atlas Platform" },
      { type: "jiraSource", id: "js-2", name: "Atlas Scrum" },
      { type: "jiraSource", id: "js-3", name: "Nova Kanban" },
    ]);

    const gitlab = confirmed.filter((target) => target.type === "repository");
    // mobile-api was saved without its GitLab ID; atlas/ghost does not exist.
    expect(gitlab.map((target) => target.id)).toEqual(["r-1", "r-2"]);
    expect(gitlab[1]).toMatchObject({
      project: { path_with_namespace: "nova/mobile-api", name: "mobile-api" },
    });
    expect(gitlab[1]!.project.id).toEqual(expect.any(Number));
  });

  it("counts the commits waiting on each Deployment Path, in the direction of the path", async () => {
    const results = byId(await runner().run(targets));
    const gaps = results.get("gitlab.repository.r-1.gaps")!;

    expect(gaps.status).toBe("pass");
    // develop is 5 commits ahead of test; preprod holds 1 hotfix master lacks.
    expect(gaps.detail).toContain("develop → test: 5 commits waiting");
    expect(gaps.detail).toContain("preprod → master: 1 commit waiting");
  });

  it("sets aside the commits a squashed Deployment already took across", async () => {
    const portal: CheckTargets = {
      jiraSources: [],
      repositories: [
        {
          id: "r-9",
          name: "web-portal",
          gitlabPath: "atlas/web-portal",
          gitlabProjectId: 102,
          coverageBranch: "develop",
          projectName: "Atlas",
          environments: flow(["test", "poc"]),
          deploymentPaths: [path("test", "poc")],
        },
      ],
    };
    const gaps = byId(await runner().run(portal)).get(
      "gitlab.repository.r-9.gaps"
    )!;

    expect(gaps.status).toBe("pass");
    // GitLab lists 5 of test's commits as missing from poc. test was
    // squashed into poc when 3 of them were made; 2 came after.
    expect(gaps.detail).toContain(
      "test → poc: 2 commits waiting (3 more already crossed in a squashed merge)"
    );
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

    // The QA field is found by name too, past a text field named alike.
    expect(results.get("jira.qa-field")).toMatchObject({
      status: "pass",
      summary: '"QA" is customfield_10300.',
    });
    expect(results.get("jira.issue-structure")).toMatchObject({
      status: "pass",
    });
    expect(results.get("jira.issue-structure")!.summary).toMatch(
      /^ATLAS-\d+ names its parent ATLAS-\d+; ATLAS-\d+ lists its \d Sub-tasks?/
    );

    // A sprint's Sub-tasks come back with it: 7 issues and their 8 Sub-tasks.
    // They are asked for as the board ranks them, by the field of that kind.
    expect(results.get("jira.source.js-2.work")).toMatchObject({
      status: "pass",
      summary:
        "Atlas Sprint 42 holds 15 issues, readable with their change history and in the board's own order (cf[10005]).",
    });
    // The past: the last closed sprint, with what was finished in it told
    // from what went on into the next one.
    expect(results.get("jira.source.js-2.past")).toMatchObject({
      status: "pass",
      summary:
        '6 closed sprints of "Atlas Scrum" can be read back. Atlas Sprint 41 held 12 issues: of those that are not Sub-tasks, 7 finished in it and 2 Carried over.',
    });
    expect(results.get("jira.source.js-3.past")).toMatchObject({
      status: "pass",
    });
    expect(results.get("jira.source.js-3.past")!.summary).toContain(
      "the 10 issues resolved in the last 12 weeks will be counted week by week"
    );
    expect(results.get("jira.source.js-2.backlog")!.summary).toContain(
      "holds 4 issues"
    );
    expect(results.get("jira.source.js-3.backlog")!.summary).toContain(
      "No scrum board here"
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
    ).toMatch(
      /5 open, 4 merged .* its changed files, its 1 approval, its latest pipeline \(success\) and 2 comments/
    );
    expect(results.get("gitlab.repository.r-1.releases")!.summary).toContain(
      'holds 4 commits since "v2.3.0"'
    );
    expect(results.get("gitlab.repository.r-1.tests")!.summary).toMatch(
      /536 tests in 3 suites, 0 failed, .* lists 536 tests with their times/
    );
    // mobile-api's pipelines upload no JUnit file.
    expect(results.get("gitlab.repository.r-2.tests")).toMatchObject({
      status: "warn",
    });
    expect(results.get("gitlab.repository.r-2.tests")!.summary).toContain(
      "published no test report"
    );
  });

  it("clones each Repository, and warns without failing when the token may not", async () => {
    const results = byId(await runner().run(targets));

    const clone = results.get("gitlab.repository.r-1.clone")!;
    expect(clone.status).toBe("pass");
    expect(clone.summary).toMatch(
      /Cloned 6 branches; develop has \d+ commits\./
    );

    const refused = byId(
      await runner({
        clones: new RepositoryClones({
          baseUrl: urls.gitlab,
          token: "a-token-without-read-repository",
          dataDir,
          mode: "simulated",
        }),
      }).run(targets)
    ).get("gitlab.repository.r-1.clone")!;
    expect(refused).toMatchObject({
      status: "warn",
      endpoint: "git fetch atlas/backend.git",
    });
    expect(refused.summary).toContain("The Insights stay empty");
    expect(refused.hint).toContain("read_repository");
  });

  it("asks the model a question and offers it a tool", async () => {
    const results = byId(
      await runner().run({ jiraSources: [], repositories: [] })
    );

    expect(results.get("llm.chat")).toMatchObject({ status: "pass" });
    expect(results.get("llm.stream")).toMatchObject({ status: "pass" });
    expect(results.get("llm.stream")!.summary).toMatch(
      /^glm-5\.3 answered in \d+ pieces\.$/
    );
    expect(results.get("llm.tools")!.summary).toContain(
      "asked to call count_open_merge_requests"
    );
  });

  it("warns when the gateway will not stream the chosen model, which notes can do without", async () => {
    const results = byId(
      await runner({ llmDefaultModel: "glm-5.3-mini" }).run({
        jiraSources: [],
        repositories: [],
      })
    );

    expect(results.get("llm.chat")).toMatchObject({ status: "pass" });
    expect(results.get("llm.stream")).toMatchObject({
      status: "warn",
      summary: "The gateway refused a streamed request (400).",
    });
    expect(results.get("llm.stream")!.detail).toContain(
      "Streaming is not supported"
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

  it("asks nothing about what a Repository is Excluded from", async () => {
    const [backend] = targets.repositories;
    const results = byId(
      await runner().run({
        jiraSources: [],
        repositories: [{ ...backend!, excluded: ["tests", "insights"] }],
      })
    );
    const asked = [...results.keys()]
      .filter((id) => id.startsWith("gitlab.repository.r-1."))
      .map((id) => id.split(".").at(-1));

    expect(asked).toEqual([
      "project",
      "environments",
      "gaps",
      "releases",
      "vulnerabilities",
      "merge-requests",
    ]);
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
