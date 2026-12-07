import { describe, expect, it } from "vitest";

import type { BoardHistory, PastIssue } from "../../collect/snapshots";
import type { Workspace } from "../../collect/workspace";
import {
  buildWorkload,
  finishedIn,
  isAboveUsual,
  pastWithoutRepeats,
  usualOf,
} from "./workload";

const DAY = 86_400_000;
const NOW = Date.parse("2026-12-06T12:00:00.000Z");
const ago = (days: number) => new Date(NOW - days * DAY).toISOString();

describe("finishedIn", () => {
  const closedAt = ago(10);

  it("goes by the resolution date where Jira has one", () => {
    expect(
      finishedIn({ done: true, resolvedAt: ago(11) }, closedAt, false)
    ).toBe(true);
    // Done by now, but only after the sprint had closed: Carried over.
    expect(
      finishedIn({ done: true, resolvedAt: ago(3) }, closedAt, false)
    ).toBe(false);
  });

  it("without a resolution date, counts a done issue in the last sprint it was in", () => {
    expect(finishedIn({ done: true, resolvedAt: null }, closedAt, false)).toBe(
      true
    );
    expect(finishedIn({ done: true, resolvedAt: null }, closedAt, true)).toBe(
      false
    );
    expect(finishedIn({ done: false, resolvedAt: null }, closedAt, false)).toBe(
      false
    );
  });
});

describe("usualOf", () => {
  it("averages over the last sprints asked for", () => {
    expect(usualOf([9, 9, 2, 4, 3], 3).usual).toBe(3);
    expect([...usualOf([9, 9, 2, 4, 3], 3).counted]).toEqual([2, 3, 4]);
  });

  it("does not count the sprints before someone held anything", () => {
    // Joined three sprints ago: the Usual is of those three, not of six.
    expect(usualOf([0, 0, 0, 4, 5, 3], 6).usual).toBe(4);
    // A sprint with nothing after that is a sprint all the same.
    expect(usualOf([4, 0, 2], 6).usual).toBe(2);
  });

  it("says nothing of fewer than two sprints", () => {
    expect(usualOf([], 6).usual).toBeNull();
    expect(usualOf([0, 0, 5], 6).usual).toBeNull();
    expect(usualOf([0, 0, 0], 6).usual).toBeNull();
  });
});

describe("isAboveUsual", () => {
  it("marks half again above the Usual, and not a difference of one issue", () => {
    expect(isAboveUsual(9, 6, 150)).toBe(true);
    expect(isAboveUsual(8, 6, 150)).toBe(false);
    // Twice a Usual of 1 is still only one issue more.
    expect(isAboveUsual(2, 1, 150)).toBe(false);
    expect(isAboveUsual(3, 1, 150)).toBe(true);
    expect(isAboveUsual(null, 4, 150)).toBe(false);
    expect(isAboveUsual(4, null, 150)).toBe(false);
  });
});

const past = (
  key: string,
  username: string | null,
  options: Partial<PastIssue> = {}
): PastIssue => ({
  key,
  summary: key,
  type: "Story",
  parentKey: null,
  assignee: username ? { username, displayName: username } : null,
  points: null,
  done: true,
  resolvedAt: null,
  ...options,
});

const workspace: Workspace = {
  members: [
    {
      id: "m-ana",
      displayName: "Ana",
      jiraUsername: "ana",
      gitlabUsername: null,
    },
  ],
  projects: [
    {
      id: "p-1",
      name: "Atlas",
      jiraSources: [
        { id: "js-1", kind: "PROJECT", externalId: "ATLAS", name: "Atlas" },
      ],
      repositories: [],
      teams: [{ id: "t-1", name: "Platform", memberIds: ["m-ana"] }],
    },
  ],
};

const build = (history: BoardHistory[], placeholders: string[] = []) =>
  buildWorkload({
    workspace,
    work: [{ project: workspace.projects[0]!, sources: [], past: history }],
    openMergeRequests: [],
    thresholds: { usualSprints: 6, aboveUsualPercent: 150 },
    placeholders,
    now: NOW,
  });

describe("buildWorkload", () => {
  const scrum: BoardHistory = {
    jiraSourceId: "js-1",
    boardId: 1,
    boardName: "Scrum",
    hasSprints: true,
    resolved: [],
    closedSprints: [
      // Newest first, as collected.
      {
        id: 2,
        name: "Sprint 2",
        startDate: ago(24),
        closedAt: ago(10),
        readAs: "",
        readAt: null,
        issues: [
          past("A-1", "ana", { resolvedAt: ago(12), points: 3 }),
          past("A-2", "default.user", { resolvedAt: ago(11), points: 5 }),
          // A Sub-task is part of a story: held, but not an outcome.
          past("A-3", "ana", { parentKey: "A-1", resolvedAt: ago(12) }),
        ],
      },
      {
        id: 1,
        name: "Sprint 1",
        startDate: ago(38),
        closedAt: ago(24),
        readAs: "",
        readAt: null,
        issues: [
          past("A-1", "ana", { resolvedAt: ago(12), points: 3 }),
          past("A-4", "bo", { resolvedAt: ago(30) }),
        ],
      },
    ],
  };

  it("lists a Team's Members even with nothing in hand, with their past", () => {
    const { people } = build([scrum]);
    expect(people.map((person) => person.displayName)).toEqual(["Ana"]);
    expect(people[0]!.past[0]).toMatchObject({
      usual: 1.5,
      // No sprint is under way, so there is nothing to set beside it.
      heldNow: null,
    });
    expect(people[0]!.past[0]!.sprints.map((sprint) => sprint.held)).toEqual([
      1, 2,
    ]);
    expect(people[0]).toMatchObject({
      usual: null,
      held: null,
      aboveUsual: false,
    });
  });

  it("counts an issue of the past given to a Placeholder for the Project, and for nobody else", () => {
    const rows = (placeholders: string[]) =>
      build([scrum], placeholders).outcomes[0]!.rows.map((row) => [
        row.name,
        ...row.outcomes.map((outcome) => outcome.finished),
      ]);
    expect(rows([])).toEqual([
      ["Atlas", 1, 2],
      ["Platform", 0, 1],
      ["Not in a Team", 1, 1],
    ]);
    expect(rows(["default.user"])).toEqual([
      ["Atlas", 1, 2],
      ["Platform", 0, 1],
      ["Not in a Team", 1, 0],
    ]);
  });

  it("adds up story points only where the board has them", () => {
    const [board] = build([scrum]).outcomes;
    expect(board!.rows[0]!.outcomes).toEqual([
      // A-1 went on into sprint 2, where it was finished.
      {
        finished: 1,
        carriedOver: 1,
        finishedPoints: 0,
        carriedOverPoints: 3,
      },
      { finished: 2, carriedOver: 0, finishedPoints: 8, carriedOverPoints: 0 },
    ]);
  });

  it("counts a board without sprints week by week, with nothing Carried over", () => {
    const kanban: BoardHistory = {
      jiraSourceId: "js-1",
      boardId: 2,
      boardName: "Kanban",
      hasSprints: false,
      closedSprints: [],
      resolved: [
        past("K-1", "ana", { resolvedAt: ago(1) }),
        past("K-2", "ana", { resolvedAt: ago(8) }),
        past("K-3", "ana", { resolvedAt: ago(9) }),
        // Older than the weeks read.
        past("K-4", "ana", { resolvedAt: ago(200) }),
      ],
    };
    const [board] = build([kanban]).outcomes;
    expect(board).toMatchObject({ by: "weeks" });
    expect(board!.periods).toHaveLength(12);
    const whole = board!.rows[0]!.outcomes;
    expect(whole.slice(-2).map((outcome) => outcome.finished)).toEqual([2, 1]);
    expect(whole.at(-1)).toEqual({
      finished: 1,
      carriedOver: null,
      finishedPoints: null,
      carriedOverPoints: null,
    });
    // Nobody has a Usual on a board without sprints.
    expect(build([kanban]).people[0]!.past).toEqual([]);
  });
});

describe("pastWithoutRepeats", () => {
  it("keeps a board, and a closed sprint two boards list, once", () => {
    const sprint = {
      id: 7,
      name: "Sprint 7",
      startDate: null,
      closedAt: null,
      issues: [],
      readAs: "",
      readAt: null,
    };
    const board = (boardId: number): BoardHistory => ({
      jiraSourceId: "js-1",
      boardId,
      boardName: `Board ${boardId}`,
      hasSprints: true,
      closedSprints: [sprint],
      resolved: [],
    });
    const once = pastWithoutRepeats([board(1), board(1), board(2)]);
    expect(once.map((one) => [one.boardId, one.closedSprints.length])).toEqual([
      [1, 1],
      [2, 0],
    ]);
  });
});
