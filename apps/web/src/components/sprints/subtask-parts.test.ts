import { describe, expect, it } from "vitest";

import type { SprintIssue } from "@teamwise/contracts";

import { groupByPart, subtaskPart } from "./subtask-parts";

const subtask = (key: string, summary: string) =>
  ({ key, summary }) as SprintIssue;

describe("subtaskPart", () => {
  it("reads the part from how the team opens a Sub-task's summary", () => {
    expect(subtaskPart("frontend - Choose a plan step")).toEqual({
      id: "frontend",
      label: "Frontend",
      discipline: "frontend",
    });
    expect(subtaskPart("backend - Choose a plan step")?.discipline).toBe(
      "backend"
    );
  });

  it("knows a Discipline however it is spelled or set apart", () => {
    for (const summary of [
      "Front-end - Choose a plan",
      "FRONT END – Choose a plan",
      "[FE] Choose a plan",
      "Frontend: choose a plan",
    ]) {
      expect(subtaskPart(summary)?.discipline, summary).toBe("frontend");
    }
    expect(subtaskPart("BE - Choose a plan")?.discipline).toBe("backend");
  });

  it("keeps a part that is not a Discipline, as written", () => {
    expect(subtaskPart("QA - Choose a plan step")).toEqual({
      id: "qa",
      label: "QA",
      discipline: null,
    });
    expect(subtaskPart("[DevOps] Choose a plan step")?.id).toBe("devops");
  });

  it("finds no part in a summary that only happens to be punctuated", () => {
    for (const summary of [
      "Test the company details step",
      // A colon is in the story's own name.
      "Onboarding wizard: choose a plan step",
      "Move the invoice templates to the renderer - again",
      "frontend",
    ]) {
      expect(subtaskPart(summary), summary).toBeNull();
    }
  });
});

describe("groupByPart", () => {
  it("puts the same part of several stories together, Disciplines first", () => {
    const groups = groupByPart([
      subtask("A-1", "QA - First story"),
      subtask("A-2", "Write the release note"),
      subtask("A-3", "backend - First story"),
      subtask("A-4", "Frontend - First story"),
      subtask("A-5", "Backend - Second story"),
    ]);
    expect(
      groups.map((group) => [
        group.label,
        group.subtasks.map((one) => one.key),
        group.alone,
      ])
    ).toEqual([
      ["Frontend", ["A-4"], false],
      ["Backend", ["A-3", "A-5"], false],
      ["QA", ["A-1"], false],
      ["A-2", ["A-2"], true],
    ]);
  });
});
