import { describe, expect, it } from "vitest";

import {
  attentionPriority,
  attentionSubject,
  byUrgency,
} from "./attention-priority";

const NOW = new Date(2026, 11, 3, 10).getTime();

describe("attentionPriority", () => {
  it("puts first what someone is waiting on, and what is broken or blocked", () => {
    expect(attentionPriority("review_requested", { draft: false })).toBe(
      "first"
    );
    expect(attentionPriority("mention")).toBe("first");
    expect(attentionPriority("pipeline_failed")).toBe("first");
    expect(attentionPriority("blocked_issue")).toBe("first");
    expect(attentionPriority("vulnerability", { critical: 1 })).toBe("first");
    expect(attentionPriority("todo", { todoAction: "approval_required" })).toBe(
      "first"
    );
  });

  it("puts next what is slowing down, and what holds nobody up yet", () => {
    expect(attentionPriority("review_requested", { draft: true })).toBe("next");
    expect(attentionPriority("vulnerability", { critical: 0 })).toBe("next");
    expect(attentionPriority("stalled_issue")).toBe("next");
    expect(attentionPriority("stale_merge_request")).toBe("next");
    expect(attentionPriority("unassigned_issue")).toBe("next");
    expect(attentionPriority("my_merge_request")).toBe("next");
    expect(attentionPriority("todo", { todoAction: "build_failed" })).toBe(
      "next"
    );
  });

  it("ranks the lead's own issues by Jira priority and due date", () => {
    const assigned = (facts: Parameters<typeof attentionPriority>[1]) =>
      attentionPriority("assigned_issue", facts, NOW);

    expect(assigned({ jiraPriority: "Highest" })).toBe("first");
    expect(assigned({ jiraPriority: "Blocker" })).toBe("first");
    expect(assigned({ jiraPriority: "High" })).toBe("next");
    expect(assigned({ jiraPriority: "Medium" })).toBe("later");
    expect(assigned({})).toBe("later");

    // Overdue or due today outranks the priority name; a few days out presses.
    expect(assigned({ jiraPriority: "Low", dueDate: "2026-12-01" })).toBe(
      "first"
    );
    expect(assigned({ jiraPriority: "Low", dueDate: "2026-12-03" })).toBe(
      "first"
    );
    expect(assigned({ jiraPriority: "Low", dueDate: "2026-12-06" })).toBe(
      "next"
    );
    expect(assigned({ jiraPriority: "Low", dueDate: "2026-12-20" })).toBe(
      "later"
    );
  });

  it("lets an unknown to-do wait", () => {
    expect(attentionPriority("todo", { todoAction: "marked" })).toBe("later");
    expect(attentionPriority("todo", { todoAction: "something_new" })).toBe(
      "later"
    );
  });
});

describe("attentionSubject", () => {
  it("is shared by items about the same issue or the same Merge Request", () => {
    expect(
      attentionSubject({
        key: "jira-mention:ATLAS-151:9",
        target: { type: "jira_issue", issueKey: "ATLAS-151" },
      })
    ).toBe(
      attentionSubject({
        key: "blocked-issue:ATLAS-151",
        target: { type: "jira_issue", issueKey: "ATLAS-151" },
      })
    );
    expect(
      attentionSubject({
        key: "gitlab-review_requested:1",
        target: {
          type: "merge_request",
          gitlabProjectId: 101,
          iid: 318,
          reference: "atlas/backend!318",
        },
      })
    ).toBe("merge-request:atlas/backend!318");
  });

  it("keeps apart items that only share a Repository", () => {
    expect(
      attentionSubject({ key: "pipeline-failed:env:1", target: null })
    ).not.toBe(attentionSubject({ key: "vulnerabilities:repo", target: null }));
  });
});

describe("byUrgency", () => {
  it("orders by priority, then kind, then what has waited longest", () => {
    const items = [
      { priority: "next", kind: "stalled_issue", occurredAt: "2026-12-01" },
      { priority: "first", kind: "review_requested", occurredAt: "2026-12-03" },
      { priority: "first", kind: "review_requested", occurredAt: "2026-12-01" },
      { priority: "first", kind: "vulnerability", occurredAt: null },
      { priority: "later", kind: "assigned_issue", occurredAt: "2026-11-01" },
      { priority: "first", kind: "pipeline_failed", occurredAt: "2026-12-02" },
    ] as const;

    expect(
      [...items]
        .sort(byUrgency)
        .map((item) => `${item.kind} ${item.occurredAt}`)
    ).toEqual([
      "pipeline_failed 2026-12-02",
      "vulnerability null",
      "review_requested 2026-12-01",
      "review_requested 2026-12-03",
      "stalled_issue 2026-12-01",
      "assigned_issue 2026-11-01",
    ]);
  });
});
