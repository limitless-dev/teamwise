import { describe, expect, it } from "vitest";

import type { SprintIssue } from "@teamwise/contracts";

import {
  ageOf,
  byAttention,
  cut,
  dueOf,
  familiesOf,
  kindOf,
  outcomeIn,
  PRIORITIES,
  shareOfUsual,
  shortNames,
} from "./workload-helpers";

const NOW = new Date("2026-12-06T12:00:00.000Z");
const ago = (days: number) =>
  new Date(NOW.getTime() - days * 86_400_000).toISOString();

const issue = (
  key: string,
  fields: Partial<SprintIssue> = {}
): SprintIssue => ({
  key,
  url: `https://jira.test/browse/${key}`,
  summary: key,
  type: "Story",
  status: "To Do",
  statusCategory: "todo",
  priority: null,
  assignee: null,
  memberId: null,
  placeholder: null,
  qa: null,
  qaMemberId: null,
  parentKey: null,
  links: [],
  points: null,
  updatedAt: null,
  statusChangedAt: null,
  lastStatusChange: null,
  dueDate: null,
  fixVersions: [],
  blocked: false,
  stalled: false,
  ...fields,
});

describe("cut", () => {
  it("counts by a word, most first, and names the issues without one", () => {
    const issues = [
      issue("A-1", { priority: "High" }),
      issue("A-2", { priority: "High" }),
      issue("A-3", { priority: "Low" }),
      issue("A-4"),
    ];
    expect(cut(issues, (one) => one.priority, { none: "No priority" })).toEqual(
      [
        { label: "High", count: 2 },
        { label: "Low", count: 1 },
        { label: "No priority", count: 1 },
      ]
    );
  });

  it("keeps a fixed order where one is given, whatever the counts", () => {
    const issues = [
      issue("A-1", { priority: "Low" }),
      issue("A-2", { priority: "Low" }),
      issue("A-3", { priority: "Highest" }),
    ];
    expect(
      cut(issues, (one) => one.priority, { order: PRIORITIES }).map(
        (slice) => slice.label
      )
    ).toEqual(["Highest", "Low"]);
  });
});

describe("kindOf", () => {
  it("names a Sub-task by its Part, and anything else by its type", () => {
    expect(kindOf(issue("A-1", { type: "Bug" }))).toBe("Bug");
    expect(
      kindOf(issue("A-2", { parentKey: "A-1", summary: "frontend - Sign in" }))
    ).toBe("Frontend");
    expect(
      kindOf(issue("A-3", { parentKey: "A-1", summary: "Write the tests" }))
    ).toBe("Other Sub-tasks");
  });
});

describe("ageOf and dueOf", () => {
  it("says how long an issue has sat in its status", () => {
    const sat = (days: number) =>
      ageOf(issue("A-1", { statusChangedAt: ago(days) }), NOW);
    expect([sat(1), sat(5), sat(10), sat(30)]).toEqual([
      "Under 3 days",
      "3 to 7 days",
      "1 to 2 weeks",
      "Over 2 weeks",
    ]);
    // Read without its history, as on a board without sprints.
    expect(ageOf(issue("A-2"), NOW)).toBe("Not known");
  });

  it("says when an issue is due", () => {
    expect(dueOf(issue("A-1"), NOW)).toBe("No due date");
    expect(dueOf(issue("A-2", { dueDate: "2026-12-09" }), NOW)).toBe(
      "Due within a week"
    );
    expect(dueOf(issue("A-3", { dueDate: "2027-02-01" }), NOW)).toBe(
      "Due later"
    );
  });
});

describe("familiesOf", () => {
  it("puts under a chosen story its Sub-tasks, whoever holds them", () => {
    const story = issue("A-1");
    const everything = [
      story,
      issue("A-2", { parentKey: "A-1" }),
      issue("A-3", { parentKey: "A-9" }),
    ];
    const [family] = familiesOf([story], everything);
    expect(family!.subtasks.map((subtask) => subtask.key)).toEqual(["A-2"]);
  });
});

describe("byAttention", () => {
  it("lists what needs the lead first, and finished work last", () => {
    const sorted = byAttention([
      issue("A-1", { statusCategory: "done" }),
      issue("A-2"),
      issue("A-3", { statusCategory: "in_progress", stalled: true }),
      issue("A-4", { statusCategory: "in_progress", blocked: true }),
      issue("A-5", { statusCategory: "in_progress" }),
    ]);
    expect(sorted.map((one) => one.key)).toEqual([
      "A-4",
      "A-3",
      "A-5",
      "A-2",
      "A-1",
    ]);
  });
});

describe("shortNames", () => {
  it("leaves off what every name opens with", () => {
    expect(shortNames(["Atlas Sprint 41", "Atlas Sprint 42"])).toEqual([
      "41",
      "42",
    ]);
    expect(shortNames(["Atlas Sprint 41", "Hardening"])).toEqual([
      "Atlas Sprint 41",
      "Hardening",
    ]);
    // Never down to nothing.
    expect(shortNames(["Sprint", "Sprint"])).toEqual(["Sprint", "Sprint"]);
    expect(shortNames(["Atlas Sprint 41"])).toEqual(["Atlas Sprint 41"]);
  });
});

describe("shareOfUsual and outcomeIn", () => {
  it("sets what is held beside the Usual only when there is one", () => {
    expect(shareOfUsual({ held: 6, usual: 4 })).toBe(1.5);
    expect(shareOfUsual({ held: 6, usual: null })).toBeNull();
    expect(shareOfUsual({ held: null, usual: 4 })).toBeNull();
  });

  it("reads an outcome in issues or in story points", () => {
    const outcome = {
      finished: 7,
      carriedOver: 2,
      finishedPoints: 26,
      carriedOverPoints: 7,
    };
    expect(outcomeIn(outcome, "issues")).toEqual({
      finished: 7,
      carriedOver: 2,
    });
    expect(outcomeIn(outcome, "points")).toEqual({
      finished: 26,
      carriedOver: 7,
    });
  });
});
