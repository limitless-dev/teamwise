import type {
  AttentionItem,
  AttentionKind,
  AttentionPriority,
} from "@teamwise/contracts";

import type { AttentionFacts } from "../../collect/snapshots";

// The rules that rank what needs attention. They are fixed and simple on
// purpose, so the screen can say in one line why an item is where it is:
//
//   first: someone is waiting on the lead, or something is broken or blocked
//   next:  work that is slowing down, or the lead's own that is pressing
//   later: the lead's own, with nobody waiting and no date close

/** What the rules look at beyond the kind. */
export type PriorityFacts = AttentionFacts & {
  /** Open critical vulnerabilities, for the "vulnerability" kind. */
  critical?: number;
};

// Jira priority names differ between instances; these cover Jira's default
// scheme and the older Blocker-to-Trivial one.
const TOP_PRIORITY = /^(highest|blocker|critical|urgent)$/i;
const HIGH_PRIORITY = /^(high|major)$/i;

/** A due date this close makes the lead's own issue pressing. */
const DUE_SOON_DAYS = 3;
const DAY_MS = 86_400_000;

/** To-dos where someone else cannot go on until the lead acts. */
const TODO_FIRST = new Set(["approval_required"]);
/** To-dos about the lead's own work going wrong, or a request to answer. */
const TODO_NEXT = new Set([
  "build_failed",
  "unmergeable",
  "merge_train_removed",
  "review_submitted",
  "added_approver",
  "member_access_requested",
]);

/** Whole days from today until a plain YYYY-MM-DD day; negative once past. */
function daysUntil(day: string, now: number): number | null {
  const then = Date.parse(`${day.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(then)) return null;
  const today = new Date(now);
  const start = Date.UTC(
    today.getFullYear(),
    today.getMonth(),
    today.getDate()
  );
  return Math.round((then - start) / DAY_MS);
}

export function attentionPriority(
  kind: AttentionKind,
  facts: PriorityFacts = {},
  now = Date.now()
): AttentionPriority {
  switch (kind) {
    case "pipeline_failed":
    case "blocked_issue":
    case "mention":
      return "first";
    case "review_requested":
      // A draft is shared early; its author is not held up yet.
      return facts.draft ? "next" : "first";
    case "vulnerability":
      return (facts.critical ?? 0) > 0 ? "first" : "next";
    case "assigned_issue": {
      const due = facts.dueDate ? daysUntil(facts.dueDate, now) : null;
      const name = facts.jiraPriority ?? "";
      if (TOP_PRIORITY.test(name) || (due !== null && due <= 0)) {
        return "first";
      }
      if (HIGH_PRIORITY.test(name) || (due !== null && due <= DUE_SOON_DAYS)) {
        return "next";
      }
      return "later";
    }
    case "todo": {
      const action = facts.todoAction ?? "";
      if (TODO_FIRST.has(action)) return "first";
      return TODO_NEXT.has(action) ? "next" : "later";
    }
    case "my_merge_request":
    case "stalled_issue":
    case "stale_merge_request":
    case "unassigned_issue":
    case "orphaned_area":
      return "next";
  }
}

/**
 * What an item is about. Items about the same Jira issue or the same Merge
 * Request share a subject; anything else is its own.
 */
export function attentionSubject(
  item: Pick<AttentionItem, "key" | "target">
): string {
  if (item.target?.type === "jira_issue") {
    return `issue:${item.target.issueKey}`;
  }
  if (item.target?.type === "merge_request") {
    return `merge-request:${item.target.reference}`;
  }
  return item.key;
}

const PRIORITY_ORDER: AttentionPriority[] = ["first", "next", "later"];

/** Within a priority: what is broken, then who is waiting, then the rest. */
const KIND_ORDER: AttentionKind[] = [
  "pipeline_failed",
  "blocked_issue",
  "vulnerability",
  "mention",
  "review_requested",
  "assigned_issue",
  "my_merge_request",
  "todo",
  "stalled_issue",
  "stale_merge_request",
  "unassigned_issue",
  "orphaned_area",
];

/** Most pressing first; within a kind, what has waited longest. */
export function byUrgency(
  a: Pick<AttentionItem, "priority" | "kind" | "occurredAt">,
  b: Pick<AttentionItem, "priority" | "kind" | "occurredAt">
): number {
  return (
    PRIORITY_ORDER.indexOf(a.priority) - PRIORITY_ORDER.indexOf(b.priority) ||
    KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) ||
    // An item with no date sorts after the dated ones.
    (a.occurredAt ?? "~").localeCompare(b.occurredAt ?? "~")
  );
}
