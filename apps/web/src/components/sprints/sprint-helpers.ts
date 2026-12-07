import type { Sprint, SprintIssue, Tally } from "@teamwise/contracts";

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
function sortIssues(issues: Array<SprintIssue>): Array<SprintIssue> {
  return [...issues].sort(
    (a, b) =>
      rank(a) - rank(b) ||
      a.key.localeCompare(b.key, undefined, { numeric: true })
  );
}

/** An issue with the Sub-tasks under it: one row of an issue table. */
export interface IssueFamily {
  issue: SprintIssue;
  subtasks: Array<SprintIssue>;
}

/**
 * Puts each Sub-task under its parent. Parents and the Sub-tasks under one
 * both keep the order the issues came in, which is Jira's. A Sub-task whose
 * parent is not in the list stands as a row of its own.
 */
export function nestIssues(issues: Array<SprintIssue>): Array<IssueFamily> {
  const keys = new Set(issues.map((issue) => issue.key));
  const under = new Map<string, Array<SprintIssue>>();
  const families: Array<IssueFamily> = [];
  for (const issue of issues) {
    if (issue.parentKey !== null && keys.has(issue.parentKey)) {
      under.set(issue.parentKey, [
        ...(under.get(issue.parentKey) ?? []),
        issue,
      ]);
    } else {
      families.push({ issue, subtasks: [] });
    }
  }
  return families.map(({ issue }) => ({
    issue,
    subtasks: under.get(issue.key) ?? [],
  }));
}

/**
 * Open work that needs the lead first, in each family as well: for a list
 * Jira has no order of its own for.
 */
export function byAttention(families: Array<IssueFamily>): Array<IssueFamily> {
  const byKey = new Map(families.map((family) => [family.issue.key, family]));
  return sortIssues(families.map((family) => family.issue)).map((issue) => ({
    issue,
    subtasks: sortIssues(byKey.get(issue.key)!.subtasks),
  }));
}

/** Issues that stand on their own: everything but nested Sub-tasks. */
export const withoutSubtasks = (issues: Array<SprintIssue>) =>
  nestIssues(issues).map((family) => family.issue);

export const isOpen = (issue: SprintIssue) => issue.statusCategory !== "done";

/** Somewhere issues can be moved to: a sprint, or the Backlog (null). */
export interface MoveTarget {
  sprintId: number | null;
  name: string;
}

export const BACKLOG: MoveTarget = { sprintId: null, name: "Backlog" };

/** One issue as a line of plain text, for pasting into a message. */
export const issueLine = (issue: SprintIssue) =>
  `${issue.key} ${issue.summary} (${issue.status}, ${issue.assignee?.displayName ?? "unassigned"})`;

/** Jira's own list of exactly these issues, opened from one of their links. */
export function jiraListUrl(issues: Array<SprintIssue>): string | null {
  const first = issues[0]?.url;
  const at = first?.indexOf("/browse/") ?? -1;
  if (!first || at === -1) return null;
  const jql = `key in (${issues.map((issue) => issue.key).join(", ")})`;
  return `${first.slice(0, at)}/issues/?jql=${encodeURIComponent(jql)}`;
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
  const open = issues.filter(isOpen);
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

/**
 * How far a sprint's work has come against how much of its time has gone:
 * two measurements on one scale, and no opinion about either. Counted in
 * story points when the sprint has them, in issues otherwise. Null for a
 * sprint without both dates, or with nothing in it.
 */
export function sprintPace(
  sprint: Pick<Sprint, "startDate" | "endDate" | "issueTally" | "pointTally">,
  now: Date = new Date()
): {
  done: number;
  total: number;
  unit: "point" | "issue";
  daysGone: number;
  days: number;
} | null {
  if (!sprint.startDate || !sprint.endDate) return null;
  const tally = sprint.pointTally ?? sprint.issueTally;
  const total = tallyTotal(tally);
  const days = daysUntil(sprint.endDate, new Date(sprint.startDate));
  if (total === 0 || days <= 0) return null;
  const daysGone = days - daysUntil(sprint.endDate, now);
  return {
    done: tally.done,
    total,
    unit: sprint.pointTally ? "point" : "issue",
    daysGone: Math.min(Math.max(daysGone, 0), days),
    days,
  };
}

/** 5 → "5", 2.5 → "2.5": story points without float noise. */
export function formatPoints(points: number): string {
  return String(Math.round(points * 10) / 10);
}
