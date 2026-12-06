import { describe, expect, it } from "vitest";

import {
  DEFAULT_SETTINGS,
  type JiraSourceWork,
  type SprintIssue,
} from "@teamwise/contracts";

import {
  enrichSources,
  withoutRepeats,
} from "../api/dashboards/sprint-enrichment";
import { IntegrationError } from "../integrations/http/integration-error";
import { toGapSide } from "./gaps.collector";
import { issueKeyFinder, mergeRequestReference, ProblemLog } from "./helpers";
import { groupByPackage, UNKNOWN_MANIFEST } from "./vulnerabilities.collector";

describe("issueKeyFinder", () => {
  it("finds keys of the known Jira projects in titles, branch names and messages", () => {
    const find = issueKeyFinder(["ATLAS", "nova"]);

    expect(
      find(
        "ATLAS-147 Validate VAT number",
        "bugfix/atlas-147-vat-number",
        "Also touches NOVA-58.\n\nEncoded as UTF-8, see RFC-3629"
      )
    ).toEqual(["ATLAS-147", "NOVA-58"]);
  });

  it("ignores look-alikes when no Jira project is known yet", () => {
    const find = issueKeyFinder([]);

    expect(find("Fix CVE-2024 handling in SHA-256 path (PAY-12)")).toEqual([
      "PAY-12",
    ]);
  });

  it("does not read part of a longer word as a key", () => {
    expect(issueKeyFinder(["ATLAS"])("XATLAS-1 and ATLAS-2b")).toEqual([]);
  });
});

describe("toGapSide", () => {
  const commit = (
    id: string,
    title: string,
    parents: number,
    date: string
  ) => ({
    id,
    title,
    committed_date: date,
    parent_ids: Array.from({ length: parents }, (_, index) => `p${index}`),
  });

  it("counts changes, sets merge commits aside, and dates the oldest change", () => {
    const side = toGapSide(
      [
        commit("a".repeat(40), "ATLAS-1 First", 1, "2026-11-01T10:00:00Z"),
        commit(
          "b".repeat(40),
          "Merge branch 'test' into 'stage'",
          2,
          "2026-11-03T10:00:00Z"
        ),
        commit("c".repeat(40), "ATLAS-2 Second", 1, "2026-11-02T10:00:00Z"),
      ],
      issueKeyFinder(["ATLAS"])
    );

    expect(side).toMatchObject({
      count: 2,
      mergeCount: 1,
      oldestAt: "2026-11-01T10:00:00.000Z",
      issueKeys: ["ATLAS-1", "ATLAS-2"],
    });
    // Newest first, without the merge commit.
    expect(side.commits.map((c) => c.title)).toEqual([
      "ATLAS-2 Second",
      "ATLAS-1 First",
    ]);
  });
});

describe("groupByPackage", () => {
  const finding = (
    id: string,
    severity: string,
    state: string,
    file: string | null
  ) => ({
    id,
    title: `Finding ${id}`,
    severity,
    state,
    file,
    dependency: null,
    version: null,
    detectedAt: null,
    resolvedAt: null,
    url: null,
  });

  it("groups findings by manifest and counts open ones by severity", () => {
    const grouped = groupByPackage([
      finding("1", "low", "detected", "package.json"),
      finding("2", "critical", "confirmed", "package.json"),
      finding("3", "high", "resolved", "package.json"),
      finding("4", "unknown", "detected", "api/pom.xml"),
      finding("5", "medium", "dismissed", null),
    ]);

    expect(grouped.open).toEqual({
      critical: 1,
      high: 0,
      medium: 0,
      low: 1,
      other: 1,
    });
    expect(grouped.resolved).toBe(1);
    expect(grouped.dismissed).toBe(1);
    expect(grouped.packages.map((pkg) => pkg.manifest)).toEqual([
      UNKNOWN_MANIFEST,
      "api/pom.xml",
      "package.json",
    ]);
    // Within a Package: open before closed, worst first.
    expect(grouped.packages[2]!.vulnerabilities.map((v) => v.id)).toEqual([
      "2",
      "1",
      "3",
    ]);
  });
});

describe("enrichSources", () => {
  const now = Date.parse("2026-12-10T00:00:00Z");
  const issue = (
    key: string,
    statusCategory: SprintIssue["statusCategory"],
    statusChangedAt: string | null,
    username: string | null = null
  ): SprintIssue => ({
    key,
    url: "",
    summary: key,
    type: null,
    status: "",
    statusCategory,
    priority: null,
    assignee: username ? { username, displayName: username } : null,
    memberId: null,
    placeholder: null,
    qa: null,
    qaMemberId: null,
    parentKey: null,
    links: [],
    points: null,
    updatedAt: "2026-12-09T00:00:00Z",
    statusChangedAt,
    lastStatusChange: null,
    dueDate: null,
    fixVersions: [],
    blocked: false,
    stalled: false,
  });
  const settings = (placeholders: string[] = []) => ({
    thresholds: { ...DEFAULT_SETTINGS.thresholds, stalledIssueDays: 3 },
    placeholders,
  });
  const source = (issues: SprintIssue[]): JiraSourceWork => ({
    jiraSourceId: "00000000-0000-4000-8000-000000000001",
    kind: "PROJECT",
    externalId: "ATLAS",
    name: "Atlas",
    boards: [],
    openIssues: issues,
    problem: null,
  });

  it("marks started work that went quiet as stalled, and nothing else", () => {
    const [enriched] = enrichSources(
      [
        source([
          issue("A-1", "in_progress", "2026-12-01T00:00:00Z"),
          issue("A-2", "in_progress", "2026-12-09T00:00:00Z"),
          issue("A-3", "todo", "2026-11-01T00:00:00Z"),
          issue("A-4", "done", "2026-11-01T00:00:00Z"),
        ]),
      ],
      [],
      settings(),
      now
    );

    expect(
      enriched!.openIssues.filter((i) => i.stalled).map((i) => i.key)
    ).toEqual(["A-1"]);
  });

  it("matches an assignee to a Member by Jira username, whatever the case", () => {
    const [enriched] = enrichSources(
      [source([issue("A-1", "todo", null, "Nora.Dev")])],
      [
        {
          id: "00000000-0000-4000-8000-0000000000aa",
          displayName: "Nora",
          jiraUsername: "nora.dev",
          gitlabUsername: null,
        },
      ],
      settings(),
      now
    );

    expect(enriched!.openIssues[0]!.memberId).toBe(
      "00000000-0000-4000-8000-0000000000aa"
    );
  });

  it("leaves an issue given to a Placeholder with nobody, and says who Jira names", () => {
    const nora = {
      id: "00000000-0000-4000-8000-0000000000aa",
      displayName: "Nora",
      jiraUsername: "nora.dev",
      gitlabUsername: null,
    };
    const [enriched] = enrichSources(
      [
        source([
          issue("A-1", "todo", null, "Jira.Default"),
          issue("A-2", "todo", null, "nora.dev"),
          issue("A-3", "todo", null),
        ]),
      ],
      [nora, { ...nora, id: "bb", jiraUsername: "jira.default" }],
      settings(["jira.default"]),
      now
    );

    const [held, noras, nobodys] = enriched!.openIssues;
    // Whatever the case of the username, and even if a Member has it.
    expect(held).toMatchObject({
      assignee: null,
      memberId: null,
      placeholder: { username: "Jira.Default" },
    });
    expect(noras).toMatchObject({
      assignee: { username: "nora.dev" },
      memberId: nora.id,
      placeholder: null,
    });
    expect(nobodys).toMatchObject({ assignee: null, placeholder: null });
  });
});

describe("ProblemLog", () => {
  const failure = (kind: "not_found" | "unreachable") =>
    new IntegrationError({
      system: "gitlab",
      kind,
      message: `GitLab: ${kind}`,
    });

  it("records what failed and lets the refresh carry on", async () => {
    const log = new ProblemLog();

    const missing = await log.attempt("gitlab", "Tags of a/b", async () => {
      throw failure("not_found");
    });
    const fine = await log.attempt("gitlab", "Tags of a/c", async () => 3);

    expect(missing).toMatchObject({ ok: false, notFound: true });
    // One unreadable Repository is not an outage.
    expect(log.outage).toBe(false);
    expect(fine).toEqual({ ok: true, value: 3 });
    expect(log.problems).toEqual([
      {
        system: "gitlab",
        subject: "Tags of a/b",
        message: "GitLab: not_found",
        failureKind: "not_found",
      },
    ]);
  });

  it("reports a system that is out once, and stops asking it", async () => {
    const log = new ProblemLog();
    let calls = 0;
    const task = async () => {
      calls += 1;
      throw failure("unreachable");
    };

    await log.attempt("gitlab", "Tags of a/b", task);
    await log.attempt("gitlab", "Tags of a/c", task);
    // Another system is unaffected.
    const jira = await log.attempt("jira", "Issues", async () => "ok");

    expect(calls).toBe(1);
    expect(log.outage).toBe(true);
    expect(log.problems).toHaveLength(1);
    expect(log.problems[0]).toMatchObject({
      subject: "GitLab",
      failureKind: "unreachable",
    });
    expect(jira.ok).toBe(true);
  });

  it("reports an outage once even when several reads fail side by side", async () => {
    const log = new ProblemLog();
    const task = async () => {
      await Promise.resolve();
      throw failure("unreachable");
    };

    await Promise.all([
      log.attempt("gitlab", "Tags of a/b", task),
      log.attempt("gitlab", "Tags of a/c", task),
      log.attempt("gitlab", "Tags of a/d", task),
    ]);

    expect(log.problems).toHaveLength(1);
  });

  it("lets a programming error through instead of hiding it", async () => {
    await expect(
      new ProblemLog().attempt("jira", "Issues", async () => {
        throw new TypeError("boom");
      })
    ).rejects.toThrow("boom");
  });
});

describe("mergeRequestReference", () => {
  it("builds the path!iid form GitLab itself uses", () => {
    expect(
      mergeRequestReference(
        "https://gitlab.example.com/group/sub/repo/-/merge_requests/42",
        42
      )
    ).toBe("group/sub/repo!42");
  });
});

describe("withoutRepeats", () => {
  const sprint = (id: number) => ({
    id,
    name: `Sprint ${id}`,
    state: "active",
    startDate: null,
    endDate: null,
    goal: null,
    issues: [],
    issueTally: { todo: 0, inProgress: 0, done: 0 },
    pointTally: null,
  });
  const upcoming = (id: number) => ({
    id,
    name: `Sprint ${id}`,
    startDate: null,
    endDate: null,
    issues: [],
  });
  const board = (
    boardId: number,
    active: number[],
    next: number[] = []
  ): JiraSourceWork["boards"][number] => ({
    boardId,
    boardName: `Board ${boardId}`,
    boardType: "scrum",
    activeSprints: active.map(sprint),
    upcomingSprints: next.map(upcoming),
    openIssues: [],
    backlog: [],
    backlogTotal: 0,
  });
  const source = (
    jiraSourceId: string,
    boards: JiraSourceWork["boards"]
  ): JiraSourceWork => ({
    jiraSourceId,
    kind: "PROJECT",
    externalId: "ATLAS",
    name: "Atlas",
    boards,
    openIssues: [],
    problem: null,
  });
  const shape = (sources: JiraSourceWork[]) =>
    sources.map((s) =>
      s.boards.map((b) => ({
        board: b.boardId,
        active: b.activeSprints.map((x) => x.id),
        next: b.upcomingSprints.map((x) => x.id),
      }))
    );

  it("shows a sprint that two boards list under the first board only", () => {
    const result = withoutRepeats([
      source("a", [board(12, [42], [43]), board(13, [42, 50], [43])]),
    ]);

    expect(shape(result)).toEqual([
      [
        { board: 12, active: [42], next: [43] },
        { board: 13, active: [50], next: [] },
      ],
    ]);
  });

  it("drops a board that has nothing but sprints already shown", () => {
    const result = withoutRepeats([
      source("a", [board(12, [42], [43]), board(13, [42], [43])]),
    ]);

    expect(shape(result)).toEqual([[{ board: 12, active: [42], next: [43] }]]);
  });

  it("keeps a board that has no sprints at all, and repeats across sources", () => {
    const result = withoutRepeats([
      source("a", [board(12, [42]), board(14, [])]),
      source("b", [board(12, [42]), board(13, [42])]),
    ]);

    expect(shape(result)).toEqual([
      [
        { board: 12, active: [42], next: [] },
        { board: 14, active: [], next: [] },
      ],
      [],
    ]);
  });
});
