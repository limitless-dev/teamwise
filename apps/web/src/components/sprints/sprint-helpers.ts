import type { SprintIssue, Tally } from "@teamwise/contracts";

import { daysUntil, formatDate, plural } from "@/lib/format";

export const NO_WORK: Tally = { todo: 0, inProgress: 0, done: 0 };

export const tallyTotal = (tally: Tally) =>
  tally.todo + tally.inProgress + tally.done;

/** Work not yet done: what someone is still carrying. */
export const tallyOpen = (tally: Tally) => tally.todo + tally.inProgress;

/** Blocked first, then stalled, in progress, to do, and done last. */
function rank(issue: SprintIssue): number {
  if (issue.statusCategory === "done") return 4;
  if (issue.blocked) return 0;
  if (issue.stalled) return 1;
  return issue.statusCategory === "in_progress" ? 2 : 3;
}

/** Open work first, so what needs the lead is at the top. */
export function sortIssues(issues: Array<SprintIssue>): Array<SprintIssue> {
  return [...issues].sort(
    (a, b) =>
      rank(a) - rank(b) ||
      a.key.localeCompare(b.key, undefined, { numeric: true })
  );
}

/** Past its due date and still not done. */
export function isOverdue(issue: SprintIssue): boolean {
  return (
    issue.dueDate !== null &&
    issue.statusCategory !== "done" &&
    daysUntil(issue.dueDate) < 0
  );
}

/** What a list of issues holds that a lead would want counted. */
export function countOpenTrouble(issues: Array<SprintIssue>) {
  const open = issues.filter((issue) => issue.statusCategory !== "done");
  return {
    blocked: open.filter((issue) => issue.blocked).length,
    stalled: open.filter((issue) => issue.stalled).length,
    unassigned: open.filter((issue) => issue.assignee === null).length,
  };
}

/** "Nov 23, 2026 to Dec 7, 2026", or what is known of it. */
export function sprintDates(
  startDate: string | null,
  endDate: string | null
): string | null {
  if (startDate && endDate) {
    return `${formatDate(startDate)} to ${formatDate(endDate)}`;
  }
  if (startDate) return `Starts ${formatDate(startDate)}`;
  if (endDate) return `Ends ${formatDate(endDate)}`;
  return null;
}

/** How long a sprint has left, or by how much it has run over. */
export function sprintTimeLeft(
  endDate: string | null
): { label: string; overdue: boolean } | null {
  if (!endDate) return null;
  const days = daysUntil(endDate);
  if (days > 0) return { label: `${plural(days, "day")} left`, overdue: false };
  if (days === 0) return { label: "Ends today", overdue: false };
  return { label: `${plural(-days, "day")} overdue`, overdue: true };
}

/** 5 → "5", 2.5 → "2.5": story points without float noise. */
export function formatPoints(points: number): string {
  return String(Math.round(points * 10) / 10);
}
