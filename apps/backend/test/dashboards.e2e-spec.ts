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
  AttentionView,
  EnvironmentMerge,
  EnvironmentsView,
  JiraBulkOptions,
  JiraBulkResult,
  JiraIssueOptions,
  Member,
  MergeRequestComments,
  MergeRequestOptions,
  MergeRequestSummaryRuns,
  MergeRequestSummaryStates,
  MergeRequestsView,
  ProjectDetail,
  RefreshStatus,
  ReleasesView,
  Repository,
  Settings,
  SprintsView,
  TestsView,
  TimelineView,
  VulnerabilitiesView,
  WorkloadView,
  Writing,
  WritingResponse,
  Writings,
} from "@teamwise/contracts";
import { STANDARD_FLOW } from "@teamwise/contracts";

import { AppModule } from "../src/app.module";
import { SprintsCollector } from "../src/collect/sprints.collector";
import { ApiExceptionFilter } from "../src/common/api-exception.filter";
import { loadConfig } from "../src/config/config";
import { SIM_GITLAB } from "../src/simulator/fixtures/world";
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
  /** Asks for a text and waits, as a screen would, until it is written. */
  async function written(path: string, body?: unknown): Promise<Writing> {
    const asked = await call<WritingResponse>("POST", path, body);
    expect(asked.status).toBe(202);
    return (await get<WritingResponse>(`/ai/writings/${asked.body.writing.id}`))
      .writing;
  }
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
    expect(after.kinds).toHaveLength(9);
    for (const kind of after.kinds) {
      expect(kind.fetchedAt, kind.kind).not.toBeNull();
      expect(kind.problems, kind.kind).toEqual([]);
      expect(kind.lastError, kind.kind).toBeNull();
    }
  });

  it("shows each Environment's pipeline result and the Gap along each Deployment Path", async () => {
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

    // develop holds 24 commits and test 19: five wait to be deployed.
    const developToTest = gap("develop", "test");
    expect(developToTest.ahead!.count).toBe(5);
    expect(developToTest.behind!.count).toBe(0);
    expect(developToTest.ahead!.commits).toHaveLength(5);
    expect(developToTest.ahead!.issueKeys).toContain("ATLAS-147");
    // The issues named in those commits come with their Jira details.
    expect(view.issues["ATLAS-147"]).toMatchObject({
      summary: "Invoice PDF shows the wrong VAT number",
    });

    // stage carries the merge commit of the last Deployment: not a change of
    // its own, so it does not count as stage being ahead of test.
    expect(gap("test", "stage").behind).toMatchObject({
      count: 0,
      mergeCount: 1,
    });
    // The hotfix made on preprod was never merged back to master.
    expect(gap("master", "preprod").behind).toMatchObject({ count: 1 });
    expect(gap("master", "preprod").behind!.issueKeys).toEqual(["ATLAS-160"]);
  });

  it("does not count as waiting what a squashed Deployment already took across", async () => {
    const view = await get<EnvironmentsView>("/environments");
    const repository = view.projects[0]!.repositories.find(
      (r) => r.repositoryId === portal.id
    )!;
    const idOf = (name: string) =>
      repository.environments.find((e) => e.name === name)!.environmentId;
    const testToPoc = repository.gaps.find(
      (g) =>
        g.sourceEnvironmentId === idOf("test") &&
        g.targetEnvironmentId === idOf("poc")
    )!;

    // test was squashed into poc at its 29th commit, so poc has those
    // changes in one commit of its own and none of test's commits. GitLab
    // lists all 5 of test's commits since their histories last met; only the
    // 2 made after the Deployment wait.
    expect(testToPoc.ahead).toMatchObject({ count: 2, squashedCount: 3 });
    expect(testToPoc.ahead!.commits).toHaveLength(2);
    // The squash commit holds test's changes: it is not a change poc made.
    expect(testToPoc.behind).toMatchObject({ count: 0, squashedCount: 1 });
    expect(testToPoc.problem).toBeNull();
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

    // Ranked: someone waiting or something broken first, the rest after.
    expect(find("review_requested", "atlas/backend!318")!.priority).toBe(
      "first"
    );
    expect(find("pipeline_failed", "atlas/web-portal")!.priority).toBe("first");
    expect(find("assigned_issue", "ATLAS-160")!.priority).toBe("first");
    expect(find("assigned_issue", "ATLAS-142")!.priority).toBe("next");
    expect(find("stalled_issue", "ATLAS-156")!.priority).toBe("next");
    const order = view.items.map((item) => item.priority);
    expect(order).toEqual([
      ...order.filter((priority) => priority === "first"),
      ...order.filter((priority) => priority === "next"),
      ...order.filter((priority) => priority === "later"),
    ]);
    // Being blocked and the mention asking to chase it are one subject.
    expect(find("blocked_issue", "ATLAS-151")!.subject).toBe(
      find("mention", "ATLAS-151")!.subject
    );
    expect(view.counts.first).toBe(
      new Set(
        view.items
          .filter((item) => item.priority === "first")
          .map((item) => item.subject)
      ).size
    );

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
    // Jira lists the sprint under both of Atlas's boards; it shows once.
    expect(
      atlas.sources.flatMap((source) =>
        source.boards.flatMap((board) => board.activeSprints)
      )
    ).toHaveLength(1);
    const sprint = atlas.sources[0]!.boards[0]!.activeSprints[0]!;

    expect(sprint.name).toBe("Atlas Sprint 42");
    // The sprint holds 7 issues and their 8 Sub-tasks; the tally counts the 7.
    expect(sprint.issues).toHaveLength(15);
    expect(sprint.issueTally).toEqual({ todo: 2, inProgress: 4, done: 1 });
    // Story points are found by the field's name, not a fixed field ID.
    expect(sprint.pointTally).toEqual({ todo: 7, inProgress: 21, done: 3 });
    // They stand as the board ranks them, which is how Jira shows the
    // sprint: neither by key nor by status.
    expect(
      sprint.issues.filter((i) => i.parentKey === null).map((i) => i.key)
    ).toEqual([
      "ATLAS-147",
      "ATLAS-156",
      "ATLAS-143",
      "ATLAS-142",
      "ATLAS-151",
      "ATLAS-152",
      "ATLAS-155",
    ]);
    expect(
      sprint.issues.filter((i) => i.parentKey === "ATLAS-156").map((i) => i.key)
    ).toEqual(["ATLAS-179", "ATLAS-177", "ATLAS-178"]);

    const issue = (key: string) => sprint.issues.find((i) => i.key === key)!;
    expect(issue("ATLAS-151")).toMatchObject({ blocked: true });
    expect(issue("ATLAS-156")).toMatchObject({ stalled: true });
    expect(issue("ATLAS-143")).toMatchObject({
      memberId: nora.id,
      stalled: false,
    });

    const platform = atlas.teams.find((team) => team.teamName === "Platform")!;
    // A Sub-task is work its assignee carries, whoever holds the story.
    expect(platform.members[0]).toMatchObject({
      displayName: "Nora Haddad",
      issueTally: { todo: 0, inProgress: 2, done: 0 },
      openIssueKeys: ["ATLAS-143", "ATLAS-171"],
      openMergeRequests: 1,
    });
    // People with work here who are in no Team are still shown.
    const others = atlas.teams.find((team) => team.teamId === null)!.members;
    expect(others.map((member) => member.displayName)).toContain("Omar Rahman");
    // The stories someone tests are counted beside what is assigned to them.
    expect(
      others.find((member) => member.displayName === "Lina Park")
    ).toMatchObject({
      openIssueKeys: ["ATLAS-173"],
      // In the sprint's order, like everything read from it.
      qaIssueKeys: ["ATLAS-143", "ATLAS-142"],
    });
    // One story and three Sub-tasks.
    expect(atlas.unassigned).toBe(4);
  });

  it("shows a story's Sub-tasks, links and QA, the sprint ahead and the Backlog", async () => {
    const view = await get<SprintsView>("/sprints");
    const board = view.projects[0]!.sources[0]!.boards[0]!;
    const sprint = board.activeSprints[0]!;
    const issue = (key: string) => sprint.issues.find((i) => i.key === key)!;

    // The QA field is found by its name, like story points.
    expect(view.qaField).toBe("QA");
    expect(issue("ATLAS-142")).toMatchObject({
      assignee: { displayName: "Sam Lead (simulated)" },
      qa: { username: "lina.qa", displayName: "Lina Park" },
      parentKey: null,
    });
    expect(issue("ATLAS-147").qa).toBeNull();

    expect(
      sprint.issues
        .filter((i) => i.parentKey === "ATLAS-142")
        .map((i) => [i.key, i.status, i.assignee?.displayName ?? null])
    ).toEqual([
      ["ATLAS-171", "In Progress", "Nora Haddad"],
      ["ATLAS-172", "To Do", null],
      ["ATLAS-173", "To Do", "Lina Park"],
    ]);
    expect(issue("ATLAS-171").memberId).toBe(nora.id);

    // A link is worded from this issue's side of it.
    expect(issue("ATLAS-156").links).toEqual([
      expect.objectContaining({
        relation: "is blocked by",
        key: "ATLAS-151",
        status: "Blocked",
        statusCategory: "in_progress",
      }),
    ]);
    expect(issue("ATLAS-147").links[0]).toMatchObject({
      relation: "relates to",
      key: "ATLAS-160",
    });

    expect(board.upcomingSprints).toHaveLength(1);
    expect(board.upcomingSprints[0]).toMatchObject({ name: "Atlas Sprint 43" });
    expect(board.upcomingSprints[0]!.issues.map((i) => i.key)).toEqual([
      "ATLAS-164",
      "ATLAS-165",
    ]);

    // The Backlog lists parents only; their Sub-tasks are asked for by key.
    expect(board.backlogTotal).toBe(4);
    expect(board.backlog.map((i) => [i.key, i.parentKey])).toEqual([
      ["ATLAS-162", null],
      ["ATLAS-161", null],
      ["ATLAS-163", null],
      ["ATLAS-160", null],
      ["ATLAS-176", "ATLAS-163"],
    ]);

    // What is planned is not work under way: nobody is carrying it yet.
    const attention = await get<AttentionView>("/attention");
    expect(
      attention.items.filter((item) =>
        ["ATLAS-161", "ATLAS-162", "ATLAS-164"].some((key) =>
          item.key.includes(key)
        )
      )
    ).toEqual([]);
  });

  it("shows what each person holds across Projects beside their own Usual", async () => {
    const view = await get<WorkloadView>("/workload");
    const person = (name: string) =>
      view.people.find((one) => one.displayName === name)!;
    const keys = (issues: Array<{ key: string }>) =>
      issues.map((issue) => issue.key).sort();

    // The heaviest load first, whoever is a Member and whoever is not.
    expect(view.people.map((one) => one.displayName)).toEqual([
      "Omar Rahman",
      "Nora Haddad",
      "Sam Lead (simulated)",
      "Lina Park",
    ]);

    // Omar holds a task and every Sub-task of it: 5 issues, where he held
    // 2.3 a sprint over the six sprints before. That is marked.
    const omar = person("Omar Rahman");
    expect(omar).toMatchObject({
      memberId: null,
      issueTally: { todo: 2, inProgress: 3, done: 0 },
      held: 5,
      usual: 2.3,
      aboveUsual: true,
    });
    expect(omar.past).toHaveLength(1);
    expect(omar.past[0]).toMatchObject({
      projectName: "Atlas",
      boardName: "Atlas Scrum",
      usual: 2.3,
      heldNow: 5,
    });
    // Oldest first. A task two sprints in the making counts in both. The
    // task Carried over from sprint 41 counts there too, without the
    // Sub-tasks it was given after that sprint had closed.
    expect(omar.past[0]!.sprints.map((sprint) => sprint.held)).toEqual([
      2, 2, 2, 4, 2, 2,
    ]);
    expect(
      omar.issues.map((issue) => [issue.key, issue.carriedOver]).sort()
    ).toEqual([
      ["ATLAS-151", 0],
      ["ATLAS-156", 1],
      ["ATLAS-177", 0],
      ["ATLAS-178", 0],
      ["ATLAS-179", 0],
    ]);
    // A person's past says how much they held, and nothing of what was
    // finished: that is said of a Team or a Project only.
    expect(Object.keys(omar.past[0]!.sprints[0]!).sort()).toEqual([
      "closedAt",
      "counted",
      "held",
      "id",
      "name",
    ]);

    const noraLoad = person("Nora Haddad");
    expect(noraLoad).toMatchObject({
      memberId: nora.id,
      projectIds: [project.id],
      held: 2,
      usual: 3.2,
      aboveUsual: false,
    });
    expect(noraLoad.teamIds).toHaveLength(1);
    // Planned is not current: the next sprint's work is beside the load.
    expect(keys(noraLoad.plannedNext)).toEqual(["ATLAS-165"]);
    expect(keys(noraLoad.issues)).toEqual(["ATLAS-143", "ATLAS-171"]);

    // An issue says where it sits and how many sprints it has been through.
    expect(
      person("Sam Lead (simulated)").issues.find(
        (issue) => issue.key === "ATLAS-147"
      )
    ).toMatchObject({
      projectName: "Atlas",
      sprint: { id: 42, name: "Atlas Sprint 42" },
      carriedOver: 2,
    });
    // What someone tests is beside their load, not in it.
    const lina = person("Lina Park");
    expect(keys(lina.toTest)).toEqual(["ATLAS-142", "ATLAS-143"]);
    expect(keys(lina.issues)).toEqual(["ATLAS-152", "ATLAS-173"]);

    expect(keys(view.unassigned)).toEqual([
      "ATLAS-155",
      "ATLAS-172",
      "ATLAS-174",
      "ATLAS-175",
    ]);
    expect(view).toMatchObject({ usualSprints: 6, aboveUsualPercent: 150 });
    expect(view.freshness.map((entry) => entry.kind)).toEqual([
      "sprints",
      "mergeRequests",
    ]);
  });

  it("counts what the Project and its Team finished and Carried over, sprint by sprint", async () => {
    const view = await get<WorkloadView>("/workload");
    // Atlas's second board sees the same sprints; they are counted once.
    expect(view.outcomes).toHaveLength(1);
    const [board] = view.outcomes;
    expect(board).toMatchObject({ boardName: "Atlas Scrum", by: "sprints" });
    expect(board!.periods.map((period) => period.name)).toEqual(
      [36, 37, 38, 39, 40, 41].map((id) => `Atlas Sprint ${id}`)
    );
    const counts = (name: string) =>
      board!.rows
        .find((row) => row.name === name)!
        .outcomes.map((outcome) => [outcome.finished, outcome.carriedOver]);

    expect(board!.rows.map((row) => [row.name, row.whole])).toEqual([
      ["Atlas", true],
      ["Platform", false],
      ["Not in a Team", false],
    ]);
    // Stories and tasks, not their Sub-tasks. An issue finished a sprint
    // later is Carried over from the first and finished in the second.
    expect(counts("Atlas")).toEqual([
      [8, 0],
      [8, 1],
      [9, 0],
      [9, 1],
      [8, 1],
      [7, 2],
    ]);
    expect(counts("Platform")).toEqual([
      [3, 0],
      [3, 1],
      [4, 0],
      [2, 0],
      [3, 0],
      [3, 0],
    ]);
    expect(board!.rows[0]!.outcomes.at(-1)).toEqual({
      finished: 7,
      carriedOver: 2,
      finishedPoints: 26,
      carriedOverPoints: 7,
    });
  });

  it("keeps a closed sprint as it was first read, and applies the Usual's settings without collecting again", async () => {
    const heldBy = async (name: string) => {
      const view = await get<WorkloadView>("/workload");
      return view.people
        .find((one) => one.displayName === name)!
        .past[0]!.sprints.map((sprint) => sprint.held);
    };
    const reassign = (to: unknown) =>
      call<JiraBulkResult>("POST", "/actions/jira/bulk", {
        issueKeys: ["ATLAS-131"],
        change: { type: "assign", to },
      });
    const before = await heldBy("Nora Haddad");

    // A story Nora finished in sprint 41 is handed to someone else long
    // after. The closed sprint is not read again, so it still counts for
    // whoever held it when teamwise read it (ADR 0004).
    await reassign({ who: "me" });
    await refresh();
    expect(await heldBy("Nora Haddad")).toEqual(before);
    await reassign({ who: "member", memberId: nora.id });

    const settings = await get<Settings>("/settings");
    await call("PUT", "/settings", {
      ...settings,
      thresholds: {
        ...settings.thresholds,
        usualSprints: 3,
        aboveUsualPercent: 200,
      },
    });
    // Over the last three sprints alone Omar held 2.7, and 5 is not twice
    // as much.
    const view = await get<WorkloadView>("/workload");
    const omar = view.people.find((one) => one.displayName === "Omar Rahman")!;
    expect(omar).toMatchObject({ usual: 2.7, held: 5, aboveUsual: false });
    expect(omar.past[0]!.sprints.map((sprint) => sprint.counted)).toEqual([
      false,
      false,
      false,
      true,
      true,
      true,
    ]);
    await call("PUT", "/settings", settings);
  });

  it("applies a changed threshold without collecting again", async () => {
    const settings = await get<Settings>("/settings");
    await call("PUT", "/settings", {
      ...settings,
      thresholds: {
        ...settings.thresholds,
        staleMergeRequestDays: 30,
        stalledIssueDays: 30,
      },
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

  it("counts an issue given to a Placeholder as unassigned, without collecting again", async () => {
    const settings = await get<Settings>("/settings");
    // Omar holds two issues of the sprint. Usernames match whatever the case.
    await call("PUT", "/settings", { ...settings, placeholders: ["Omar.Dev"] });

    const atlas = (await get<SprintsView>("/sprints")).projects[0]!;
    const sprint = atlas.sources[0]!.boards[0]!.activeSprints[0]!;
    for (const key of ["ATLAS-151", "ATLAS-156"]) {
      // Nobody holds it, and who Jira names is still said.
      expect(sprint.issues.find((issue) => issue.key === key)).toMatchObject({
        assignee: null,
        memberId: null,
        placeholder: { username: "omar.dev", displayName: "Omar Rahman" },
      });
    }
    // The one story and three Sub-tasks without an assignee, and Omar's two
    // with the three Sub-tasks he holds.
    expect(atlas.unassigned).toBe(9);
    // A Placeholder carries no work.
    expect(
      atlas.teams.flatMap((team) => team.members.map((m) => m.displayName))
    ).not.toContain("Omar Rahman");

    const attention = await get<AttentionView>("/attention");
    expect(
      attention.items.find(
        (item) =>
          item.kind === "unassigned_issue" && item.reference === "ATLAS-156"
      )
    ).toMatchObject({ actor: null });

    // There is nobody to mention on such an issue.
    const asked = await call<JiraBulkResult>("POST", "/actions/jira/bulk", {
      issueKeys: ["ATLAS-156"],
      change: {
        type: "comment",
        body: "Who takes this?",
        mentionAssignee: true,
      },
    });
    expect(asked.body.results[0]).toMatchObject({
      succeeded: true,
      summary: "Commented: Who takes this?",
    });

    await call("DELETE", "/settings");
    const back = (await get<SprintsView>("/sprints")).projects[0]!;
    expect(back.unassigned).toBe(4);
    expect(
      back.sources[0]!.boards[0]!.activeSprints[0]!.issues.find(
        (issue) => issue.key === "ATLAS-156"
      )
    ).toMatchObject({
      assignee: { displayName: "Omar Rahman" },
      placeholder: null,
    });
  });

  it("lists Merge Requests and tells a Deployment and a Merge down from ordinary work", async () => {
    const view = await get<MergeRequestsView>("/merge-requests");

    expect(view.open.map((mr) => mr.reference).sort()).toEqual([
      "atlas/backend!311",
      "atlas/backend!318",
      "atlas/backend!320",
      "atlas/backend!321",
      "atlas/backend!322",
      "atlas/web-portal!204",
      "atlas/web-portal!206",
    ]);
    expect(view.open.find((mr) => mr.iid === 318)).toMatchObject({
      issueKeys: ["ATLAS-147"],
      reviewers: [{ username: "lead.sim" }],
      environmentMerge: null,
    });
    // What the status of an open one is read from. Merged ones are not asked.
    expect(view.open.find((mr) => mr.iid === 320)).toMatchObject({
      pipeline: { status: "success" },
      approvals: {
        approvedBy: [{ username: "nora.dev", name: "Nora Haddad" }],
        left: 0,
      },
    });
    expect(view.open.find((mr) => mr.iid === 321)).toMatchObject({
      pipeline: { status: "failed" },
      approvals: { approvedBy: [], left: 1 },
    });
    expect(view.merged.every((mr) => mr.approvals === null)).toBe(true);
    const titles = (merge: EnvironmentMerge) =>
      view.merged
        .filter((mr) => mr.environmentMerge === merge)
        .map((mr) => mr.title);
    expect(titles("deployment")).toEqual([
      "Deploy test to poc",
      "Deploy develop to test",
      "Deploy test to stage",
      "Deploy stage to master",
    ]);
    // The same two branches the other way round are not a Deployment.
    expect(titles("merge_down")).toEqual(["Merge test down to develop"]);
    expect(view.open.find((mr) => mr.iid === 322)).toMatchObject({
      environmentMerge: "deployment",
    });
  });

  it("shows Releases with what each contained, and what is still unreleased", async () => {
    const view = await get<ReleasesView>("/releases");
    const repository = view.projects[0]!.repositories.find(
      (r) => r.repositoryId === backend.id
    )!;

    expect(repository.productionBranch).toBe("master");
    // Newest first, a year of them, and GitLab has no more than were read.
    expect(repository.releases).toHaveLength(25);
    expect(
      repository.releases.slice(0, 3).map((release) => release.tag)
    ).toEqual(["v2.3.1", "v2.3.0", "v2.2.2"]);
    expect(repository.releases.at(-1)!.tag).toBe("v1.6.0");
    expect(repository.olderNotRead).toBe(false);
    expect(repository.releases[0]!.commitCount).toBe(4);
    expect(repository.unreleased).toMatchObject({ count: 1 });
    expect(view.projects[0]!.versions.map((version) => version.name)).toEqual([
      "2.3.0",
      "2.3.1",
      "2.4.0",
    ]);
  });

  it("puts releases, Deployments, sprint dates and due dates on one timeline", async () => {
    const view = await get<TimelineView>("/timeline");
    const kinds = new Set(view.events.map((event) => event.kind));

    expect([...kinds].sort()).toEqual([
      "deployment",
      "issue_due",
      "issue_moved",
      "merge_down",
      "merged",
      "release",
      "sprint_end",
      "sprint_start",
      "version_due",
    ]);
    const times = view.events.map((event) => Date.parse(event.at));
    expect(times).toEqual([...times].sort((a, b) => a - b));
    // Named for the merge it is, with no word on what runs afterwards.
    expect(
      view.events.find((event) => event.kind === "deployment")!.title
    ).toBe("backend: Deployment from stage to master");
    expect(
      view.events.find((event) => event.kind === "merge_down")
    ).toMatchObject({
      title: "backend: Merge down from test to develop",
      from: "test",
      to: "develop",
    });
    // Recent changes: who moved which issue, and what was merged.
    expect(
      view.events.find((event) => event.key.startsWith("issue-moved:ATLAS-152"))
    ).toMatchObject({
      title: "ATLAS-152 moved to Done: Session expires during a long upload",
      detail: "From To Do by Lina Park",
      // The same event in parts, as the Timeline screen draws it.
      subject: "ATLAS-152",
      summary: "Session expires during a long upload",
      from: "To Do",
      to: "Done",
      statusCategory: "done",
      person: "Lina Park",
    });
    expect(
      view.events.find((event) => event.kind === "deployment")
    ).toMatchObject({ subject: "backend", from: "stage", to: "master" });
    expect(
      view.events.find((event) => event.kind === "merged")!.title
    ).toContain("ATLAS-152 Keep the session alive");
    // Nothing in the simulated data is past its date and unfinished.
    expect(view.events.filter((event) => event.overdue)).toEqual([]);
  });

  it("reports each Repository's tests: how many, which suites, what failed, how long", async () => {
    const view = await get<TestsView>("/tests");
    const of = (id: string) =>
      view.projects[0]!.repositories.find((r) => r.repositoryId === id)!;

    const tests = of(backend.id).tests!;
    expect(tests.branch).toBe("develop");
    expect(tests.pipeline).toMatchObject({ status: "success" });
    // The whole pipeline takes longer than its tests: builds and waiting too.
    expect(tests.pipeline!.seconds).toBeGreaterThan(tests.testSeconds!);
    expect(tests.tally).toEqual({
      total: 536,
      passed: 533,
      failed: 0,
      skipped: 3,
    });
    expect(
      tests.suites.map((suite) => [suite.name, suite.tally.total]).sort()
    ).toEqual([
      ["contract", 28],
      ["integration", 96],
      ["unit", 412],
    ]);
    // The list holds the slowest tests when there are more than it keeps.
    expect(tests.cases).toHaveLength(500);
    expect(tests.cases[0]).toMatchObject({
      suite: "integration",
      status: "passed",
    });
    expect(tests.cases[0]!.seconds).toBeGreaterThan(tests.cases[499]!.seconds!);

    // Failed tests head the list, even when the pipeline itself passed.
    const portalTests = of(portal.id).tests!;
    expect(portalTests.tally).toMatchObject({ total: 274, failed: 2 });
    expect(portalTests.cases.slice(0, 3).map((test) => test.status)).toEqual([
      "failed",
      "failed",
      "passed",
    ]);

    // One reading per finished pipeline, oldest first, for the trends.
    expect(tests.history.map((reading) => reading.tests)).toEqual([
      476, 491, 506, 521, 536,
    ]);
    expect(tests.history.at(-1)).toMatchObject({
      coverage: 84.2,
      failed: 0,
      status: "success",
    });
  });

  it("reports coverage with its trend, and reads no pipeline twice", async () => {
    const view = await get<TestsView>("/tests");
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

    await call("POST", "/refresh", { kinds: ["coverage"] });
    const again = (
      await get<TestsView>("/tests")
    ).projects[0]!.repositories.find((r) => r.repositoryId === backend.id)!;
    expect(again.coverage!.points).toHaveLength(5);
    expect(again.tests!.history).toHaveLength(5);
  });

  it("reports vulnerabilities per Package: open, resolved and dismissed", async () => {
    const view = await get<VulnerabilitiesView>("/vulnerabilities");
    const of = (id: string) =>
      view.projects[0]!.repositories.find((r) => r.repositoryId === id)!;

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
    ).toHaveLength(25);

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

  it("says when a write has been collected again, from a reading that began after it", async () => {
    const holder = async () => {
      const atlas = (await get<SprintsView>("/sprints")).projects[0]!;
      const issue = atlas.sources[0]!.boards[0]!.activeSprints[0]!.issues.find(
        (one) => one.key === "ATLAS-147"
      )!;
      return issue.assignee?.displayName ?? null;
    };
    const assign = (memberId: string | null) =>
      call("POST", "/actions/jira/issues/ATLAS-147/assign", { memberId });
    await get("/refresh/written");
    expect(await holder()).toBe("Nora Haddad");

    // The write answers as soon as Jira took it. The wait that follows ends
    // when the new reading is stored, and no refresh is asked for.
    await assign(null);
    await get("/refresh/written");
    expect(await holder()).toBeNull();

    // A collection under way that read Jira before the change would store
    // the issue as it was, so the one waited for is the one after it. Here
    // such a collection is held between its reading and its storing.
    const sprints = app.get(SprintsCollector);
    const collect = sprints.collect.bind(sprints);
    let store = () => {};
    const stored = new Promise<void>((resolve) => (store = resolve));
    let read = () => {};
    const hasRead = new Promise<void>((resolve) => (read = resolve));
    sprints.collect = async (workspace) => {
      sprints.collect = collect;
      const collected = await collect(workspace);
      read();
      await stored;
      return collected;
    };
    const underWay = call("POST", "/refresh", { kinds: ["sprints"] });
    await hasRead;
    await assign(nora.id);
    store();
    await get("/refresh/written");
    expect(await holder()).toBe("Nora Haddad");
    await underWay;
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

  it("changes several issues on one confirmation, and says what came of each", async () => {
    const bulk = (issueKeys: string[], change: unknown) =>
      call<JiraBulkResult>("POST", "/actions/jira/bulk", { issueKeys, change });
    const summaries = (result: { body: JiraBulkResult }) =>
      result.body.results.map((r) => [r.issueKey, r.succeeded, r.summary]);

    // The Sub-tasks nobody holds, across two stories, go to one person.
    const assigned = await bulk(["ATLAS-172", "ATLAS-174", "ATLAS-175"], {
      type: "assign",
      to: { who: "member", memberId: nora.id },
    });
    expect(assigned.status).toBe(200);
    expect(summaries(assigned)).toEqual([
      ["ATLAS-172", true, "Assigned to Nora Haddad"],
      ["ATLAS-174", true, "Assigned to Nora Haddad"],
      ["ATLAS-175", true, "Assigned to Nora Haddad"],
    ]);

    // "Me" is whoever the Jira token belongs to.
    const tested = await bulk(["ATLAS-147", "ATLAS-155"], {
      type: "assign_qa",
      to: { who: "me" },
    });
    expect(summaries(tested)).toEqual([
      ["ATLAS-147", true, "QA set to Sam Lead (simulated)"],
      ["ATLAS-155", true, "QA set to Sam Lead (simulated)"],
    ]);

    const options = await call<JiraBulkOptions>(
      "POST",
      "/actions/jira/bulk/options",
      { issueKeys: ["ATLAS-155", "ATLAS-142"] }
    );
    expect(options.status).toBe(200);
    expect(
      options.body.issues.map((i) => [
        i.key,
        i.status,
        i.transitions.some((t) => t.toStatus === "In Progress"),
      ])
    ).toEqual([
      ["ATLAS-155", "To Do", true],
      ["ATLAS-142", "In Progress", false],
    ]);

    // One of the two is already there. It is left alone and the other moves.
    const started = await bulk(["ATLAS-155", "ATLAS-142"], {
      type: "transition",
      toStatus: "In Progress",
    });
    expect(summaries(started)).toEqual([
      ["ATLAS-155", true, "Moved to In Progress"],
      ["ATLAS-142", false, "Moved to In Progress"],
    ]);
    expect(started.body.results[1]!.error).toContain(
      "no change to In Progress"
    );

    // Carried over to the next sprint, planned in from the Backlog, taken out.
    const moves = [
      await bulk(["ATLAS-155"], {
        type: "move",
        sprintId: 43,
        sprintName: "Atlas Sprint 43",
      }),
      await bulk(["ATLAS-161"], {
        type: "move",
        sprintId: 42,
        sprintName: "Atlas Sprint 42",
      }),
      await bulk(["ATLAS-164"], {
        type: "move",
        sprintId: null,
        sprintName: null,
      }),
      // A Sub-task goes where its parent goes; Jira's refusal is passed on.
      await bulk(["ATLAS-171"], {
        type: "move",
        sprintId: 43,
        sprintName: "Atlas Sprint 43",
      }),
    ];
    expect(moves.flatMap(summaries)).toEqual([
      ["ATLAS-155", true, "Moved to Atlas Sprint 43"],
      ["ATLAS-161", true, "Moved to Atlas Sprint 42"],
      ["ATLAS-164", true, "Moved to the Backlog"],
      ["ATLAS-171", false, "Moved to Atlas Sprint 43"],
    ]);
    expect(moves[3]!.body.results[0]!.error).toContain("sub-task");

    // A mention is written for each issue's own assignee, where it has one.
    const asked = await bulk(["ATLAS-156", "ATLAS-162"], {
      type: "comment",
      body: "Any news on this?",
      mentionAssignee: true,
    });
    expect(summaries(asked)).toEqual([
      ["ATLAS-156", true, "Commented: [~omar.dev] Any news on this?"],
      ["ATLAS-162", true, "Commented: Any news on this?"],
    ]);

    await refresh();
    const view = await get<SprintsView>("/sprints");
    const board = view.projects[0]!.sources[0]!.boards[0]!;
    const sprint = board.activeSprints[0]!;
    const next = board.upcomingSprints[0]!;
    const keys = (issues: Array<{ key: string }>) =>
      issues.map((i) => i.key).sort();

    expect(keys(sprint.issues)).toContain("ATLAS-161");
    expect(keys(sprint.issues)).not.toContain("ATLAS-155");
    // The story took its Sub-tasks along, with their new assignee.
    expect(keys(next.issues)).toEqual([
      "ATLAS-155",
      "ATLAS-165",
      "ATLAS-174",
      "ATLAS-175",
    ]);
    expect(next.issues.find((i) => i.key === "ATLAS-174")).toMatchObject({
      parentKey: "ATLAS-155",
      memberId: nora.id,
    });
    expect(next.issues.find((i) => i.key === "ATLAS-155")).toMatchObject({
      status: "In Progress",
      qa: { username: "lead.sim" },
    });
    expect(keys(board.backlog)).toContain("ATLAS-164");

    // Every write that was sent is on record, the refused one with its reason.
    const log = await get<ActionLogEntry[]>("/actions/log");
    expect(
      log.find((e) => e.target === "ATLAS-171" && e.action === "move")
    ).toMatchObject({ succeeded: false });
    expect(
      log
        .filter((e) => e.action === "assign_qa")
        .map((e) => e.target)
        .sort()
    ).toEqual(["ATLAS-147", "ATLAS-155"]);
    // The change Jira did not offer was never sent, so it is not there.
    expect(
      log.filter((e) => e.target === "ATLAS-142" && e.action === "transition")
    ).toEqual([]);
  });

  it("gives a story to one person and its Sub-tasks to others on one confirmation", async () => {
    const share = (issueKeys: string[], shares: unknown) =>
      call<JiraBulkResult>("POST", "/actions/jira/bulk", {
        issueKeys,
        change: { type: "assign_each", shares },
      });
    const holder = async (key: string) =>
      (await get<JiraIssueOptions>(`/actions/jira/issues/${key}`)).assignee;

    const shared = await share(
      ["ATLAS-155", "ATLAS-175", "ATLAS-174", "ATLAS-172"],
      [
        {
          to: { who: "member", memberId: nora.id },
          issueKeys: ["ATLAS-155", "ATLAS-175"],
        },
        { to: { who: "me" }, issueKeys: ["ATLAS-174"] },
      ]
    );
    expect(shared.status).toBe(200);
    expect(
      shared.body.results.map((r) => [r.issueKey, r.succeeded, r.summary])
    ).toEqual([
      ["ATLAS-155", true, "Assigned to Nora Haddad"],
      ["ATLAS-175", true, "Assigned to Nora Haddad"],
      ["ATLAS-174", true, "Assigned to Sam Lead (simulated)"],
      // Named, but in nobody's share: it is not sent and not guessed at.
      ["ATLAS-172", false, "Not assigned"],
    ]);
    expect(await holder("ATLAS-155")).toBe("Nora Haddad");
    expect(await holder("ATLAS-174")).toBe("Sam Lead (simulated)");

    // Each issue is its own record, like any other assignment.
    const log = await get<ActionLogEntry[]>("/actions/log");
    expect(log.slice(0, 3).map((e) => [e.action, e.succeeded])).toEqual([
      ["assign", true],
      ["assign", true],
      ["assign", true],
    ]);
    expect(
      log
        .slice(0, 3)
        .map((e) => e.target)
        .sort()
    ).toEqual(["ATLAS-155", "ATLAS-174", "ATLAS-175"]);

    // Back to how the tests after this one expect to find them.
    const undone = await share(
      ["ATLAS-155", "ATLAS-174"],
      [
        { to: { who: "nobody" }, issueKeys: ["ATLAS-155"] },
        {
          to: { who: "member", memberId: nora.id },
          issueKeys: ["ATLAS-174"],
        },
      ]
    );
    expect(undone.body.results.map((r) => r.summary)).toEqual([
      "Left unassigned",
      "Assigned to Nora Haddad",
    ]);
    expect(await holder("ATLAS-155")).toBeNull();
  });

  it("refuses a bulk change that names nothing, too much, or something that is not an issue", async () => {
    const change = { type: "assign", to: { who: "nobody" } };
    const send = (issueKeys: string[]) =>
      call("POST", "/actions/jira/bulk", { issueKeys, change });

    expect((await send([])).status).toBe(422);
    expect((await send(["ATLAS-1 OR 1=1"])).status).toBe(422);
    expect(
      (await send(Array.from({ length: 101 }, (_, i) => `ATLAS-${i + 1}`)))
        .status
    ).toBe(422);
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

  it("reads what people said on a Merge Request, thread by thread", async () => {
    const { threads, more } = await get<MergeRequestComments>(
      "/merge-requests/101/318/comments"
    );
    expect(more).toBe(false);

    // A review comment sits on its line of the changes, with its reply.
    expect(threads[0]).toMatchObject({
      position: { path: "src/invoices/vat.ts", line: 15 },
      resolved: false,
    });
    expect(threads[0]!.comments.map(({ author }) => author?.name)).toEqual([
      "Omar Rahman",
      "Nora Haddad",
    ]);

    // What GitLab noted itself is not a comment; what was just posted is.
    const said = threads.flatMap(({ comments }) => comments);
    expect(said.map(({ body }) => body)).not.toContain("added 1 commit");
    expect(said.at(-1)).toMatchObject({
      body: "Approved, thanks.",
      author: { username: "lead.sim" },
    });
    expect(threads.at(-1)).toMatchObject({ position: null, resolved: null });

    const unknown = await call("GET", "/merge-requests/101/99999/comments");
    expect(unknown.status).toBe(502);
  });

  it("keeps every summary of a Merge Request with who asked for it, and says when the changes have moved on", async () => {
    const runsPath = "/ai/merge-request-summaries/102/204";
    const summarise = async (regenerate = false) =>
      (
        await written("/ai/merge-request-summary", {
          gitlabProjectId: 102,
          iid: 204,
          regenerate,
        })
      ).note!;
    const stateOf = async () =>
      (
        await get<MergeRequestSummaryStates>("/ai/merge-request-summaries")
      ).summaries.find(({ reference }) => reference === "atlas/web-portal!204");

    await refresh();
    expect((await get<MergeRequestSummaryRuns>(runsPath)).runs).toEqual([]);
    expect(await stateOf()).toBeUndefined();

    const first = await summarise();
    expect(first).toMatchObject({
      subject: "atlas/web-portal!204",
      ranBy: { username: "lead.sim", name: "Sam Lead (simulated)" },
      outdated: false,
    });
    // Nothing changed, so asking again returns the summary already written.
    expect((await summarise()).id).toBe(first.id);
    // Asked to write it again all the same, it keeps both.
    const second = await summarise(true);
    expect(second.id).not.toBe(first.id);
    expect(
      (await get<MergeRequestSummaryRuns>(runsPath)).runs.map(({ id }) => id)
    ).toEqual([second.id, first.id]);
    expect(await stateOf()).toMatchObject({
      runs: 2,
      latest: { ranBy: { username: "lead.sim" }, outdated: false },
    });

    // Its author pushes a commit, and the next collection sees it.
    const pushed = SIM_GITLAB.mergeRequests.find(({ id }) => id === 7002)!;
    const before = pushed.sha;
    pushed.sha = "f00d".repeat(10);
    try {
      await refresh();
      expect((await stateOf())!.latest.outdated).toBe(true);
      expect(
        (await get<MergeRequestSummaryRuns>(runsPath)).runs.map(
          ({ outdated }) => outdated
        )
      ).toEqual([true, true]);

      // The commit changed no file, so the latest summary still holds: it is
      // not written a third time, and it is current again.
      expect((await summarise()).id).toBe(second.id);
      expect(await stateOf()).toMatchObject({
        runs: 2,
        latest: { outdated: false },
      });
      expect(
        (await get<MergeRequestSummaryRuns>(runsPath)).runs.map(
          ({ outdated }) => outdated
        )
      ).toEqual([false, true]);
    } finally {
      pushed.sha = before;
    }
  });

  it("writes a briefing once, keeps it, and says when the data has moved on", async () => {
    const status = await get<AiStatus>("/ai/status");
    expect(status).toMatchObject({ configured: true, model: "glm-5.3" });
    expect(status.models).toEqual([
      "glm-5.3",
      "glm-5.3-mini",
      "glm-5.3-thinking",
    ]);

    expect(
      (await get<{ note: AiNote | null }>("/ai/briefing")).note
    ).toBeNull();

    await refresh();
    const briefing = await written("/ai/briefing");
    expect(briefing).toMatchObject({
      kind: "briefing",
      subject: "daily",
      status: "done",
      model: "glm-5.3",
    });
    const note = briefing.note!;
    expect(note.content).toContain("Simulated answer from glm-5.3");
    // What the text names and teamwise has collected can be opened.
    const [named] = note.references;
    expect(note.content).toContain(named!.text);
    expect(named!.url).toMatch(/^https?:\/\//);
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

    const summary = await written("/ai/merge-request-summary", {
      gitlabProjectId: 101,
      iid: 318,
    });
    expect(summary.note).toMatchObject({
      subject: "atlas/backend!318",
      model: "glm-5.3-mini",
    });
    // The gateway will not stream this model, so it was asked the plain
    // way: the note is written all the same, with nothing to watch arrive.
    expect(summary.steps.at(-1)!.label).toBe("Waiting for glm-5.3-mini");
    expect(summary.text).toBe("");
    await call("DELETE", "/settings");
  });

  it("gives a model that thinks first the room to answer", async () => {
    const settings = await get<Settings>("/settings");
    await call("PUT", "/settings", {
      ...settings,
      aiModel: "glm-5.3-thinking",
    });
    try {
      // The usual room for a note is spent on thinking, so the first answer
      // comes back empty; teamwise asks again with more.
      const briefing = await written("/ai/briefing");
      expect(briefing.note!.content).toContain(
        "Simulated answer from glm-5.3-thinking"
      );
      // What it went through on the way is told: it thought, ran out of
      // room, was given more, thought again and wrote.
      const steps = briefing.steps.map(({ label }) => label);
      expect(steps).toEqual([
        "Reading what teamwise has collected",
        "Waiting for glm-5.3-thinking",
        "glm-5.3-thinking is thinking",
        "Giving glm-5.3-thinking more room for its answer",
        "Waiting for glm-5.3-thinking",
        "glm-5.3-thinking is thinking",
        "glm-5.3-thinking is writing",
      ]);
      expect(briefing.thinking).toContain("Nothing here may be invented");
      // The text it watched arrive is the note that was kept.
      expect(briefing.text).toBe(briefing.note!.content);

      // So does a question, which looks data up between its answers.
      const { answer } = await written("/ai/ask", {
        messages: [{ role: "user", content: "What is blocked?" }],
      });
      expect(answer!.content).toContain(
        "Simulated answer from glm-5.3-thinking"
      );
      expect(answer!.consulted.length).toBeGreaterThan(0);
    } finally {
      await call("DELETE", "/settings");
    }
  });

  it("sizes a Merge Request review to what the chosen model can read", async () => {
    const review = async () =>
      (
        await written("/ai/merge-request-summary", {
          gitlabProjectId: 101,
          iid: 311,
          regenerate: true,
        })
      ).note!;
    const sent = (note: AiNote) =>
      Number(/from the (\d+) characters/.exec(note.content)![1]);

    // The gateway states this model's context window, and the whole change
    // (a dozen files and a lockfile) fits in it.
    const large = await review();
    expect(large.model).toBe("glm-5.3");
    expect(sent(large)).toBeGreaterThan(100_000);

    // It states none for this one. The first request is refused as too
    // long; the refusal names the limit, and the review is fitted to it.
    const settings = await get<Settings>("/settings");
    await call("PUT", "/settings", { ...settings, aiModel: "glm-5.3-mini" });
    try {
      const small = await review();
      expect(small.model).toBe("glm-5.3-mini");
      expect(sent(small)).toBeLessThan(16_000 * 4);
      expect(sent(small)).toBeGreaterThan(20_000);
    } finally {
      await call("DELETE", "/settings");
    }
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
    const asked = await written("/ai/ask", {
      messages: [{ role: "user", content: "What is waiting to reach stage?" }],
      conversation: "a-conversation",
    });
    expect(asked).toMatchObject({ kind: "ask", subject: "a-conversation" });
    const answer = asked.answer!;
    expect(answer.consulted).toEqual(["Needs my attention"]);
    expect(answer.content).toContain("looked up 1 data set");
    expect(answer.references.length).toBeGreaterThan(0);
    // The lookup is one of the steps, and only the answer is the text.
    expect(asked.steps.map(({ label }) => label)).toContain(
      "Looking at Needs my attention"
    );
    expect(asked.text).toBe(answer.content);
  });

  it("goes on writing whoever is watching, tells those who are, and is asked once at a time", async () => {
    // A screen that is open hears of every Writing as it moves.
    const watching = new AbortController();
    const stream = await fetch(`${base}/ai/writings/events`, {
      signal: watching.signal,
    });
    expect(stream.headers.get("content-type")).toContain("text/event-stream");
    const heard: Writing[] = [];
    const reader = stream
      .body!.pipeThrough(new TextDecoderStream())
      .getReader();
    const listening = (async () => {
      let pending = "";
      for (;;) {
        const { value, done } = await reader.read().catch(() => ({
          value: undefined,
          done: true,
        }));
        if (done) return;
        pending += value;
        const events = pending.split("\n\n");
        pending = events.pop()!;
        for (const event of events) {
          const data = /^data: (.+)$/m.exec(event)?.[1];
          if (!data || !/^event: writing$/m.test(event)) continue;
          heard.push((JSON.parse(data) as WritingResponse).writing);
        }
      }
    })();

    // Two clicks, or two screens: one Writing.
    const [first, second] = await Promise.all([
      call<WritingResponse>("POST", "/ai/briefing"),
      call<WritingResponse>("POST", "/ai/briefing"),
    ]);
    expect(first.body.writing.status).toBe("writing");
    expect(second.body.writing.id).toBe(first.body.writing.id);
    const { id } = first.body.writing;

    // Nobody waits on the request that asked; whoever comes by finds it.
    expect(
      (await get<Writings>("/ai/writings")).writings.map(
        (writing) => writing.id
      )
    ).toContain(id);
    const ended = (await get<WritingResponse>(`/ai/writings/${id}`)).writing;
    expect(ended).toMatchObject({ status: "done", error: null });
    expect((await get<{ note: AiNote }>("/ai/briefing")).note.id).toBe(
      ended.note!.id
    );

    // The watcher saw it start, saw the text grow, and saw it end.
    await expect
      .poll(() => heard.some((w) => w.id === id && w.status === "done"))
      .toBe(true);
    watching.abort();
    await listening;
    const mine = heard.filter((writing) => writing.id === id);
    expect(mine[0]).toMatchObject({ status: "writing", text: "" });
    const lengths = mine.map(({ text }) => text.length);
    expect(lengths).toEqual([...lengths].sort((a, b) => a - b));
    expect(mine.at(-1)).toMatchObject({
      status: "done",
      note: { id: ended.note!.id },
    });

    // Once its text was taken it is let go of.
    expect((await call("DELETE", `/ai/writings/${id}`)).status).toBe(204);
    expect(
      (await get<Writings>("/ai/writings")).writings.map(
        (writing) => writing.id
      )
    ).not.toContain(id);
    expect((await call("GET", `/ai/writings/${id}`)).status).toBe(404);
  });

  it("says why a Writing failed, to whoever comes back to it", async () => {
    const failed = await written("/ai/merge-request-summary", {
      gitlabProjectId: 101,
      iid: 99999,
    });
    expect(failed).toMatchObject({
      status: "failed",
      note: null,
      error: "GitLab has nothing at this address.",
    });
    expect(failed.endedAt).not.toBeNull();
    // It is still told of, until it is asked for again.
    expect(
      (await get<Writings>("/ai/writings")).writings.find(
        (writing) => writing.id === failed.id
      )
    ).toMatchObject({ status: "failed" });
  });

  it("drafts a comment without sending anything", async () => {
    const before = (await get<ActionLogEntry[]>("/actions/log")).length;
    const draft = await written("/ai/draft-comment", {
      target: { type: "jira_issue", issueKey: "ATLAS-151" },
      intent: "Ask Omar what is blocking the credential rotation.",
    });

    expect(draft).toMatchObject({
      kind: "draft_comment",
      subject: "ATLAS-151",
    });
    expect(draft.comment!.body).toContain("Ask Omar what is blocking");
    expect(await get<ActionLogEntry[]>("/actions/log")).toHaveLength(before);
  });
});
