import { describe, expect, it } from "vitest";

import type { SprintIssue } from "@teamwise/contracts";

import { byAttention, nestIssues, sprintPace } from "./sprint-helpers";

const issue = (
  key: string,
  statusCategory: SprintIssue["statusCategory"],
  more: Partial<SprintIssue> = {}
) => ({ key, statusCategory, parentKey: null, ...more }) as SprintIssue;

/** A sprint as Jira ranks it: neither by key nor by status. */
const ranked = [
  issue("A-7", "done"),
  issue("A-9", "todo"),
  issue("A-12", "todo", { parentKey: "A-9" }),
  issue("A-3", "in_progress", { blocked: true }),
  issue("A-11", "done", { parentKey: "A-9" }),
  issue("A-10", "in_progress", { parentKey: "A-9" }),
];
const keys = (families: ReturnType<typeof nestIssues>) =>
  families.map(({ issue, subtasks }) => [
    issue.key,
    ...subtasks.map((subtask) => subtask.key),
  ]);

describe("nestIssues", () => {
  it("keeps Jira's order, of the parents and of the Sub-tasks under one", () => {
    expect(keys(nestIssues(ranked))).toEqual([
      ["A-7"],
      ["A-9", "A-12", "A-11", "A-10"],
      ["A-3"],
    ]);
  });

  it("lets a Sub-task stand alone when its parent is not in the list", () => {
    expect(keys(nestIssues(ranked.filter((one) => one.key !== "A-9")))).toEqual(
      [["A-7"], ["A-12"], ["A-3"], ["A-11"], ["A-10"]]
    );
  });
});

describe("byAttention", () => {
  it("puts open work that needs the lead first, in each family as well", () => {
    expect(keys(byAttention(nestIssues(ranked)))).toEqual([
      ["A-3"],
      ["A-9", "A-10", "A-12", "A-11"],
      ["A-7"],
    ]);
  });
});

const sprint = {
  startDate: "2026-11-24T09:00:00.000Z",
  endDate: "2026-12-08T09:00:00.000Z",
  issueTally: { todo: 2, inProgress: 4, done: 1 },
  pointTally: { todo: 7, inProgress: 21, done: 3 },
};
const on = (day: string) => new Date(`${day}T12:00:00`);

describe("sprintPace", () => {
  it("sets the work done beside the days gone", () => {
    expect(sprintPace(sprint, on("2026-12-03"))).toEqual({
      done: 3,
      total: 31,
      unit: "point",
      daysGone: 9,
      days: 14,
    });
  });

  it("counts issues for a sprint without story points", () => {
    expect(
      sprintPace({ ...sprint, pointTally: null }, on("2026-12-03"))
    ).toMatchObject({ done: 1, total: 7, unit: "issue" });
  });

  it("stays inside the sprint's dates before it starts and after it ends", () => {
    expect(sprintPace(sprint, on("2026-11-20"))?.daysGone).toBe(0);
    expect(sprintPace(sprint, on("2026-12-20"))?.daysGone).toBe(14);
  });

  it("has nothing to say without both dates or without work", () => {
    expect(sprintPace({ ...sprint, startDate: null })).toBeNull();
    expect(
      sprintPace({
        ...sprint,
        pointTally: null,
        issueTally: { todo: 0, inProgress: 0, done: 0 },
      })
    ).toBeNull();
  });
});
