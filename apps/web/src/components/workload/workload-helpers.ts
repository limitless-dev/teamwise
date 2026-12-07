import type {
  Outcome,
  OutcomePeriod,
  SprintIssue,
  WorkloadIssue,
  WorkloadPerson,
} from "@teamwise/contracts";

import { daysUntil, formatDate } from "@/lib/format";
import {
  isOpen,
  isOverdue,
  type IssueFamily,
} from "@/components/sprints/sprint-helpers";
import { subtaskPart } from "@/components/sprints/subtask-parts";

const DAY_MS = 86_400_000;

/** Work not yet done: what a person is still carrying. */
export const openCount = (person: Pick<WorkloadPerson, "issueTally">) =>
  person.issueTally.todo + person.issueTally.inProgress;

/** 2.8 → "2.8", 3 → "3": a Usual is an average, said to one decimal. */
export const sayCount = (value: number) => String(Math.round(value * 10) / 10);

/**
 * How what someone holds stands to their Usual, as a share: 1.5 is half
 * again as much. Null when there is no Usual to set it beside.
 */
export function shareOfUsual(
  person: Pick<WorkloadPerson, "held" | "usual">
): number | null {
  return person.held !== null && person.usual !== null && person.usual > 0
    ? person.held / person.usual
    : null;
}

/** One slice of a breakdown: so many issues are this. */
export interface Cut {
  label: string;
  count: number;
}

/**
 * Counts issues by the words `of` gives each, most first. `order` puts
 * known words in a fixed place instead (priorities, how old), and `none`
 * names the issues with no word.
 */
export function cut<Issue>(
  issues: Array<Issue>,
  of: (issue: Issue) => string | null | undefined,
  { order, none }: { order?: ReadonlyArray<string>; none?: string } = {}
): Array<Cut> {
  const counts = new Map<string, number>();
  for (const issue of issues) {
    const label = of(issue) ?? none;
    if (label) counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  const place = (label: string) => {
    const index = order?.indexOf(label) ?? -1;
    return index === -1 ? (order?.length ?? 0) : index;
  };
  return [...counts]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) =>
      order
        ? place(a.label) - place(b.label) || b.count - a.count
        : b.count - a.count || a.label.localeCompare(b.label)
    );
}

/** "Atlas · Atlas Sprint 42", or "Nova · no sprint" on a board without one. */
export const whereOf = (issue: WorkloadIssue) =>
  `${issue.projectName} · ${issue.sprint?.name ?? "no sprint"}`;

/** What kind of work an issue is: its Part when it says one, else its type. */
export function kindOf(issue: SprintIssue): string {
  if (issue.parentKey === null) return issue.type ?? "No type";
  return subtaskPart(issue.summary)?.label ?? "Other Sub-tasks";
}

export const AGES = [
  "Under 3 days",
  "3 to 7 days",
  "1 to 2 weeks",
  "Over 2 weeks",
] as const;
export const AGE_UNKNOWN = "Not known";

/** How long an issue has sat in its status, as one of `AGES`. */
export function ageOf(issue: SprintIssue, now: Date = new Date()): string {
  if (!issue.statusChangedAt) return AGE_UNKNOWN;
  const days = (now.getTime() - Date.parse(issue.statusChangedAt)) / DAY_MS;
  if (days < 3) return AGES[0];
  if (days <= 7) return AGES[1];
  if (days <= 14) return AGES[2];
  return AGES[3];
}

export const PRIORITIES = ["Highest", "High", "Medium", "Low", "Lowest"];

export const DUE = [
  "Overdue",
  "Due within a week",
  "Due later",
  "No due date",
] as const;

/** When an issue is due, as one of `DUE`. */
export function dueOf(issue: SprintIssue, now: Date = new Date()): string {
  if (issue.dueDate === null) return DUE[3];
  if (isOverdue(issue)) return DUE[0];
  return daysUntil(issue.dueDate, now) <= 7 ? DUE[1] : DUE[2];
}

/**
 * The chosen issues, each with the Sub-tasks under it, for the Assign
 * dialog. The Sub-tasks are looked for among everything current, since the
 * parts of one person's story are usually held by others.
 */
export function familiesOf(
  chosen: Array<SprintIssue>,
  everything: Array<SprintIssue>
): Array<IssueFamily> {
  return chosen.map((issue) => ({
    issue,
    subtasks: everything.filter((other) => other.parentKey === issue.key),
  }));
}

/** Open work first: blocked, stalled, in progress, to do, then what is done. */
export function byAttention<Issue extends SprintIssue>(
  issues: Array<Issue>
): Array<Issue> {
  const rank = (issue: Issue) =>
    !isOpen(issue)
      ? 4
      : issue.blocked
        ? 0
        : issue.stalled
          ? 1
          : issue.statusCategory === "in_progress"
            ? 2
            : 3;
  return [...issues].sort(
    (a, b) =>
      rank(a) - rank(b) ||
      a.key.localeCompare(b.key, undefined, { numeric: true })
  );
}

/**
 * Sprint names as short as they can be under a chart: what they all open
 * with is left off, so "Atlas Sprint 41" and "Atlas Sprint 42" read "41"
 * and "42". Names with nothing in common stay whole.
 */
export function shortNames(names: Array<string>): Array<string> {
  if (names.length < 2) return names;
  const words = names.map((name) => name.split(/\s+/));
  let shared = 0;
  while (
    words.every(
      (parts) =>
        parts.length > shared + 1 && parts[shared] === words[0]![shared]
    )
  ) {
    shared += 1;
  }
  return words.map((parts) => parts.slice(shared).join(" "));
}

/** What a period is called: a sprint by its name, a week by its first day. */
export function periodName(period: OutcomePeriod): string {
  if (period.name) return period.name;
  return period.startDate
    ? `Week of ${formatDate(period.startDate)}`
    : "A week";
}

/** A week under a chart: the day it starts, without the year. */
export function weekLabel(period: OutcomePeriod): string {
  if (!period.startDate) return "";
  return new Date(period.startDate).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

export type OutcomeUnit = "issues" | "points";

/** One outcome in the chosen unit. A week has nothing Carried over. */
export function outcomeIn(
  outcome: Outcome,
  unit: OutcomeUnit
): { finished: number; carriedOver: number | null } {
  return unit === "points"
    ? {
        finished: outcome.finishedPoints ?? 0,
        carriedOver: outcome.carriedOverPoints,
      }
    : { finished: outcome.finished, carriedOver: outcome.carriedOver };
}
