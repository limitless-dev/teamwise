import { NestFactory } from "@nestjs/core";
import {
  FastifyAdapter,
  type NestFastifyApplication,
} from "@nestjs/platform-fastify";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type {
  ActionLogEntry,
  AiNote,
  AiStatus,
  AskAnswer,
  AttentionView,
  DraftComment,
  EnvironmentsView,
  JiraIssueOptions,
  Member,
  MergeRequestOptions,
  MergeRequestsView,
  ProjectDetail,
  QualityView,
  RefreshStatus,
  ReleasesView,
  Repository,
  Settings,
  SprintsView,
  TimelineView,
} from "@teamwise/contracts";
import { STANDARD_FLOW } from "@teamwise/contracts";

import { AppModule } from "../src/app.module";
import { ApiExceptionFilter } from "../src/common/api-exception.filter";
import { loadConfig } from "../src/config/config";
import { TEST_DATABASE_URL, TEST_PORT } from "./test-env";

/**
 * The dashboards end to end: Projects set up through the API, data collected
 * from the built-in simulator over real HTTP, stored in Postgres, and read
 * back through the same endpoints the web app uses.
 */
describe("Dashboards, actions and AI", () => {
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
  const get = async <T>(path: string) => (await call<T>("GET", path)).body;
  const refresh = async () =>
    (await call<RefreshStatus>("POST", "/refresh", {})).body;

  let project: ProjectDetail;
  let backend: Repository;
  let portal: Repository;
  let nora: Member;

  beforeAll(async () => {
    const config = loadConfig({
      ...process.env,
      NODE_ENV: "test",
      APP_PORT: String(TEST_PORT),
      DATABASE_URL: TEST_DATABASE_URL,
      INTEGRATION_MODE: "simulated",
      POLLING_ENABLED: "false",
    });
    app = await NestFactory.create<NestFastifyApplication>(
      AppModule.register(config),
      new FastifyAdapter(),
      { logger: false }
    );
    app.useGlobalFilters(new ApiExceptionFilter());
    await app.listen(TEST_PORT, "127.0.0.1");

    project = (
      await call<ProjectDetail>("POST", "/projects", { name: "Atlas" })
    ).body;
    await call("POST", `/projects/${project.id}/jira-sources`, {
      kind: "PROJECT",
      externalId: "ATLAS",
    });
    for (const path of ["atlas/backend", "atlas/web-portal"]) {
      const created = await call<Repository>(
        "POST",
        `/projects/${project.id}/repositories`,
        { gitlabPath: path }
      );
      const withFlow = await call<Repository>(
        "PUT",
        `/repositories/${created.body.id}/flow`,
        STANDARD_FLOW
      );
      if (path === "atlas/backend") backend = withFlow.body;
      else portal = withFlow.body;
    }
    nora = (
      await call<Member>("POST", "/members", {
        displayName: "Nora Haddad",
        jiraUsername: "nora.dev",
        gitlabUsername: "nora.dev",
      })
    ).body;
    await call("POST", `/projects/${project.id}/teams`, {
      name: "Platform",
      memberIds: [nora.id],
    });
  });

  afterAll(async () => {
    // Leave the database as the other API tests expect to find it.
    if (project) await call("DELETE", `/projects/${project.id}`);
    if (nora) await call("DELETE", `/members/${nora.id}`);
    await call("DELETE", "/settings");
    await app?.close();
  });

  it("collects every kind of data on request and reports how fresh each is", async () => {
    const before = await get<RefreshStatus>("/refresh");
    expect(before.scheduler).toBe("off");
    expect(before.kinds.every((kind) => kind.fetchedAt === null)).toBe(true);

    const after = await refresh();
    expect(after.kinds).toHaveLength(8);
    for (const kind of after.kinds) {
      expect(kind.fetchedAt, kind.kind).not.toBeNull();
      expect(kind.problems, kind.kind).toEqual([]);
      expect(kind.lastError, kind.kind).toBeNull();
    }
  });

  it("shows each Environment's pipeline result and the Gap along each Promotion Path", async () => {
    const view = await get<EnvironmentsView>("/environments");
    const repository = view.projects[0]!.repositories.find(
      (r) => r.repositoryId === backend.id
    )!;
    const idOf = (name: string) =>
      repository.environments.find((e) => e.name === name)!.environmentId;
    const gap = (source: string, target: string) =>
      repository.gaps.find(
        (g) =>
          g.sourceEnvironmentId === idOf(source) &&
          g.targetEnvironmentId === idOf(target)
      )!;

    expect(
      repository.environments.map((e) => [e.name, e.pipeline?.status])
    ).toEqual([
      ["develop", "success"],
      ["test", "success"],
      ["poc", "success"],
      ["stage", "success"],
      ["master", "success"],
      ["preprod", "running"],
    ]);

    // develop holds 24 commits and test 19: five wait to be promoted.
    const developToTest = gap("develop", "test");
    expect(developToTest.ahead!.count).toBe(5);
    expect(developToTest.behind!.count).toBe(0);
    expect(developToTest.ahead!.commits).toHaveLength(5);
    expect(developToTest.ahead!.issueKeys).toContain("ATLAS-147");
    // The issues named in those commits come with their Jira details.
    expect(view.issues["ATLAS-147"]).toMatchObject({
      summary: "Invoice PDF shows the wrong VAT number",
    });

    // stage carries the merge commit of the last promotion: not a change of
    // its own, so it does not count as stage being ahead of test.
    expect(gap("test", "stage").behind).toMatchObject({
      count: 0,
      mergeCount: 1,
    });
    // The hotfix made on preprod was never merged back to master.
    expect(gap("master", "preprod").behind).toMatchObject({ count: 1 });
    expect(gap("master", "preprod").behind!.issueKeys).toEqual(["ATLAS-160"]);
  });

  it("lists what needs attention, personal and team, and remembers what was dismissed", async () => {
    const view = await get<AttentionView>("/attention");
    const find = (kind: string, reference: string) =>
      view.items.find(
        (item) => item.kind === kind && item.reference === reference
      );

    expect(find("review_requested", "atlas/backend!318")).toMatchObject({
      scope: "personal",
      projectName: "Atlas",
      target: { type: "merge_request", gitlabProjectId: 101, iid: 318 },
    });
    expect(find("assigned_issue", "ATLAS-142")).toBeDefined();
    // A Jira comment that tags the lead, with the markup made readable.
    const mention = find("mention", "ATLAS-143")!;
    expect(mention.detail).toContain("@you the invite email copy is ready");
    expect(mention.actor).toBe("Nora Haddad");

    expect(find("pipeline_failed", "atlas/web-portal")).toMatchObject({
      scope: "team",
    });
    expect(find("blocked_issue", "ATLAS-151")).toBeDefined();
    expect(find("stalled_issue", "ATLAS-156")).toBeDefined();
    expect(find("unassigned_issue", "ATLAS-155")).toBeDefined();
    expect(find("vulnerability", "atlas/backend")!.title).toContain(
      "1 critical and 1 high"
    );
    // The same Merge Request is not listed twice as both review and stale.
    expect(find("stale_merge_request", "atlas/backend!318")).toBeUndefined();

    const dismissed = await call("POST", "/attention/dismissals", {
      key: mention.key,
    });
    expect(dismissed.status).toBe(204);
    const afterwards = await get<AttentionView>("/attention");
    expect(afterwards.counts.personal).toBe(view.counts.personal - 1);
    expect(afterwards.counts.dismissed).toBe(1);
    expect(
      afterwards.items.find((item) => item.key === mention.key)!.dismissed
    ).toBe(true);

    await call("POST", "/attention/dismissals/remove", { key: mention.key });
    expect((await get<AttentionView>("/attention")).counts.dismissed).toBe(0);
  });

  it("shows the active sprint with its issues, and each Member's workload", async () => {
    const view = await get<SprintsView>("/sprints");
    const atlas = view.projects[0]!;
    const sprint = atlas.sources[0]!.boards[0]!.activeSprints[0]!;

    expect(sprint.name).toBe("Atlas Sprint 42");
    expect(sprint.issueTally).toEqual({ todo: 2, inProgress: 4, done: 1 });
    // Story points are found by the field's name, not a fixed field ID.
    expect(sprint.pointTally).toEqual({ todo: 7, inProgress: 21, done: 3 });
    expect(atlas.sources[0]!.boards[0]!.upcomingSprints[0]!.name).toBe(
      "Atlas Sprint 43"
    );

    const issue = (key: string) => sprint.issues.find((i) => i.key === key)!;
    expect(issue("ATLAS-151")).toMatchObject({ blocked: true });
    expect(issue("ATLAS-156")).toMatchObject({ stalled: true });
    expect(issue("ATLAS-143")).toMatchObject({
      memberId: nora.id,
      stalled: false,
    });

    const platform = atlas.teams.find((team) => team.teamName === "Platform")!;
    expect(platform.members[0]).toMatchObject({
      displayName: "Nora Haddad",
      issueTally: { todo: 0, inProgress: 1, done: 0 },
      openIssueKeys: ["ATLAS-143"],
      openMergeRequests: 1,
    });
    // People with work here who are in no Team are still shown.
    expect(
      atlas.teams
        .find((team) => team.teamId === null)!
        .members.map((member) => member.displayName)
    ).toContain("Omar Rahman");
    expect(atlas.unassigned).toBe(1);
  });

  it("applies a changed threshold without collecting again", async () => {
    const settings = await get<Settings>("/settings");
    await call("PUT", "/settings", {
      ...settings,
      thresholds: { staleMergeRequestDays: 30, stalledIssueDays: 30 },
    });

    const sprints = await get<SprintsView>("/sprints");
    const stalled =
      sprints.projects[0]!.sources[0]!.boards[0]!.activeSprints[0]!.issues.filter(
        (issue) => issue.stalled
      );
    expect(stalled).toEqual([]);
    const mergeRequests = await get<MergeRequestsView>("/merge-requests");
    expect(mergeRequests.open.filter((mr) => mr.stale)).toEqual([]);

    await call("DELETE", "/settings");
    expect(
      (await get<MergeRequestsView>("/merge-requests")).open
        .filter((mr) => mr.stale)
        .map((mr) => mr.reference)
    ).toEqual(["atlas/backend!311"]);
  });

  it("lists Merge Requests and tells a promotion from ordinary work", async () => {
    const view = await get<MergeRequestsView>("/merge-requests");

    expect(view.open.map((mr) => mr.reference).sort()).toEqual([
      "atlas/backend!311",
      "atlas/backend!318",
      "atlas/web-portal!204",
    ]);
    expect(view.open.find((mr) => mr.iid === 318)).toMatchObject({
      issueKeys: ["ATLAS-147"],
      reviewers: [{ username: "lead.sim" }],
      isPromotion: false,
    });
    expect(
      view.merged.filter((mr) => mr.isPromotion).map((mr) => mr.title)
    ).toEqual([
      "Promote develop to test",
      "Promote test to stage",
      "Promote stage to master",
    ]);
  });

  it("shows Releases with what each contained, and what is still unreleased", async () => {
    const view = await get<ReleasesView>("/releases");
    const repository = view.projects[0]!.repositories.find(
      (r) => r.repositoryId === backend.id
    )!;

    expect(repository.productionBranch).toBe("master");
    expect(repository.releases.map((release) => release.tag)).toEqual([
      "v2.3.1",
      "v2.3.0",
    ]);
    expect(repository.releases[0]!.commitCount).toBe(4);
    expect(repository.unreleased).toMatchObject({ count: 1 });
    expect(view.projects[0]!.versions.map((version) => version.name)).toEqual([
      "2.3.0",
      "2.3.1",
      "2.4.0",
    ]);
  });

  it("puts releases, promotions, sprint dates and due dates on one timeline", async () => {
    const view = await get<TimelineView>("/timeline");
    const kinds = new Set(view.events.map((event) => event.kind));

    expect([...kinds].sort()).toEqual([
      "issue_due",
      "issue_moved",
      "merged",
      "promotion",
      "release",
      "sprint_end",
      "sprint_start",
      "version_due",
    ]);
    const times = view.events.map((event) => Date.parse(event.at));
    expect(times).toEqual([...times].sort((a, b) => a - b));
    expect(
      view.events.find((event) => event.kind === "promotion")!.title
    ).toContain("promoted to");
    // Recent changes: who moved which issue, and what was merged.
    expect(
      view.events.find((event) => event.key.startsWith("issue-moved:ATLAS-152"))
    ).toMatchObject({
      title: "ATLAS-152 moved to Done: Session expires during a long upload",
      detail: "From To Do by Lina Park",
    });
    expect(
      view.events.find((event) => event.kind === "merged")!.title
    ).toContain("ATLAS-152 Keep the session alive");
    // Nothing in the simulated data is past its date and unfinished.
    expect(view.events.filter((event) => event.overdue)).toEqual([]);
  });

  it("reports coverage with its trend and vulnerabilities per Package", async () => {
    const view = await get<QualityView>("/quality");
    const of = (id: string) =>
      view.projects[0]!.repositories.find((r) => r.repositoryId === id)!;

    expect(of(backend.id).coverage).toMatchObject({
      branch: "develop",
      latest: 84.2,
      change: 0.6,
    });
    expect(of(backend.id).coverage!.points).toHaveLength(5);
    expect(of(portal.id).coverage).toMatchObject({
      latest: 71.9,
      change: -0.6,
    });

    const found = of(backend.id).vulnerabilities!;
    expect(found.source).toBe("graphql");
    expect(found.open).toMatchObject({ critical: 1, high: 1, low: 1 });
    expect(found.resolved).toBe(1);
    expect(found.packages.map((pkg) => pkg.manifest)).toEqual([
      "package.json",
      "services/realtime/package.json",
    ]);
    expect(found.packages[1]!.vulnerabilities[0]).toMatchObject({
      severity: "critical",
      state: "open",
      dependency: "ws",
    });
    expect(of(portal.id).vulnerabilities!.dismissed).toBe(1);

    // Collecting again reads no pipeline twice: the trend does not grow.
    await call("POST", "/refresh", { kinds: ["coverage"] });
    expect(
      (await get<QualityView>("/quality")).projects[0]!.repositories.find(
        (r) => r.repositoryId === backend.id
      )!.coverage!.points
    ).toHaveLength(5);
  });

  it("keeps the rest of the data when one Repository cannot be read, and says which", async () => {
    const ghost = await call<Repository>(
      "POST",
      `/projects/${project.id}/repositories`,
      { gitlabPath: "atlas/ghost", allowUnverified: true }
    );
    expect(ghost.status).toBe(201);

    const status = await refresh();
    const releases = status.kinds.find((kind) => kind.kind === "releases")!;
    expect(releases.problems).toHaveLength(1);
    expect(releases.problems[0]).toMatchObject({
      system: "gitlab",
      subject: "Tags of atlas/ghost",
      failureKind: "not_found",
    });
    const view = await get<ReleasesView>("/releases");
    expect(
      view.projects[0]!.repositories.find((r) => r.repositoryId === backend.id)!
        .releases
    ).toHaveLength(2);

    await call("DELETE", `/repositories/${ghost.body.id}`);
    await refresh();
  });

  it("sends a Jira comment, a status change and a reassignment, and records each", async () => {
    const options = await get<JiraIssueOptions>(
      "/actions/jira/issues/ATLAS-147"
    );
    expect(options.status).toBe("To Do");
    const inProgress = options.transitions.find(
      (transition) => transition.toStatus === "In Progress"
    )!;

    const commented = await call(
      "POST",
      "/actions/jira/issues/ATLAS-147/comment",
      {
        body: "Picking this up today.",
      }
    );
    expect(commented.status).toBe(201);
    const moved = await call(
      "POST",
      "/actions/jira/issues/ATLAS-147/transition",
      { transitionId: inProgress.id, toStatus: inProgress.toStatus }
    );
    expect(moved.status).toBe(201);
    const assigned = await call(
      "POST",
      "/actions/jira/issues/ATLAS-147/assign",
      { memberId: nora.id }
    );
    expect(assigned.status).toBe(201);

    expect(
      await get<JiraIssueOptions>("/actions/jira/issues/ATLAS-147")
    ).toMatchObject({ status: "In Progress", assignee: "Nora Haddad" });

    const log = await get<ActionLogEntry[]>("/actions/log");
    expect(
      log.filter((entry) => entry.target === "ATLAS-147").map((e) => e.summary)
    ).toEqual([
      "Assigned to Nora Haddad",
      "Moved to In Progress",
      "Commented: Picking this up today.",
    ]);
  });

  it("refuses a write with nothing to say, and anything that is not an issue key", async () => {
    const empty = await call("POST", "/actions/jira/issues/ATLAS-147/comment", {
      body: "   ",
    });
    expect(empty.status).toBe(422);

    const notAKey = await call(
      "GET",
      "/actions/jira/issues/ATLAS-1%20OR%201=1"
    );
    expect(notAKey.status).toBe(400);
  });

  it("records a write that Jira refused, with the reason", async () => {
    const refused = await call<{ code: string }>(
      "POST",
      "/actions/jira/issues/ATLAS-99999/comment",
      { body: "Hello" }
    );
    expect(refused.status).toBe(502);
    expect(refused.body.code).toBe("integration_not_found");

    const [latest] = await get<ActionLogEntry[]>("/actions/log");
    expect(latest).toMatchObject({ target: "ATLAS-99999", succeeded: false });
    expect(latest!.error).toContain("nothing at this address");
  });

  it("approves and comments on a Merge Request", async () => {
    const path = "/actions/gitlab/merge-requests/101/318";
    expect(await get<MergeRequestOptions>(path)).toMatchObject({
      reference: "atlas/backend!318",
      approvedByMe: false,
      canWrite: true,
      pipelineStatus: "success",
    });

    expect((await call("POST", `${path}/approve`)).status).toBe(201);
    expect(
      (await call("POST", `${path}/comment`, { body: "Approved, thanks." }))
        .status
    ).toBe(201);
    expect(await get<MergeRequestOptions>(path)).toMatchObject({
      approvedByMe: true,
    });
  });

  it("writes a briefing once, keeps it, and says when the data has moved on", async () => {
    const status = await get<AiStatus>("/ai/status");
    expect(status).toMatchObject({ configured: true, model: "glm-5.3" });
    expect(status.models).toEqual(["glm-5.3", "glm-5.3-mini"]);

    expect(
      (await get<{ note: AiNote | null }>("/ai/briefing")).note
    ).toBeNull();

    await refresh();
    const written = await call<{ note: AiNote }>("POST", "/ai/briefing");
    expect(written.body.note.content).toContain(
      "Simulated answer from glm-5.3"
    );
    expect((await get<{ note: AiNote }>("/ai/briefing")).note).toMatchObject({
      outdated: false,
      model: "glm-5.3",
    });

    // The lead dismisses something: the briefing no longer matches the data.
    const attention = await get<AttentionView>("/attention");
    await call("POST", "/attention/dismissals", {
      key: attention.items[0]!.key,
    });
    expect((await get<{ note: AiNote }>("/ai/briefing")).note.outdated).toBe(
      true
    );
    await call("POST", "/attention/dismissals/remove", {
      key: attention.items[0]!.key,
    });
  });

  it("uses the model chosen in Settings", async () => {
    const settings = await get<Settings>("/settings");
    await call("PUT", "/settings", { ...settings, aiModel: "glm-5.3-mini" });

    const summary = await call<{ note: AiNote }>(
      "POST",
      "/ai/merge-request-summary",
      { gitlabProjectId: 101, iid: 318 }
    );
    expect(summary.body.note).toMatchObject({
      subject: "atlas/backend!318",
      model: "glm-5.3-mini",
    });
    await call("DELETE", "/settings");
  });

  it("passes the simulator's own error bodies through, as the real systems would send them", async () => {
    // Jira names the unknown key in a 400; the issue lookup relies on that.
    const response = await fetch(
      `http://127.0.0.1:${TEST_PORT}/sim/jira/rest/api/2/search?jql=${encodeURIComponent("key in (ATLAS-142, ATLAS-99999)")}`,
      { headers: { authorization: "Bearer sim-jira-token" } }
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      errorMessages: [
        "An issue with key 'ATLAS-99999' does not exist for field 'key'.",
      ],
      errors: {},
    });
  });

  it("answers a question after letting the model look data up", async () => {
    const answer = await call<AskAnswer>("POST", "/ai/ask", {
      messages: [{ role: "user", content: "What is waiting to reach stage?" }],
    });
    expect(answer.status).toBe(201);
    expect(answer.body.consulted).toEqual(["Needs my attention"]);
    expect(answer.body.content).toContain("looked up 1 data set");
  });

  it("drafts a comment without sending anything", async () => {
    const before = (await get<ActionLogEntry[]>("/actions/log")).length;
    const draft = await call<DraftComment>("POST", "/ai/draft-comment", {
      target: { type: "jira_issue", issueKey: "ATLAS-151" },
      intent: "Ask Omar what is blocking the credential rotation.",
    });

    expect(draft.status).toBe(201);
    expect(draft.body.body).toContain("Ask Omar what is blocking");
    expect(await get<ActionLogEntry[]>("/actions/log")).toHaveLength(before);
  });
});
