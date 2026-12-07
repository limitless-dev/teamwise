import {
  placeholderTest,
  type JiraSourceWork,
  type Settings,
  type SourceBoard,
  type SprintIssue,
} from "@teamwise/contracts";

import type { WorkspaceMember } from "../../collect/workspace";

const DAY_MS = 86_400_000;

/**
 * Adds what depends on the current settings to collected sprint issues:
 * which Member an assignee is, whether the assignee is only a Placeholder,
 * and whether the issue has stalled.
 */
export function enrichSources(
  sources: JiraSourceWork[],
  members: WorkspaceMember[],
  { thresholds, placeholders }: Pick<Settings, "thresholds" | "placeholders">,
  now = Date.now()
): JiraSourceWork[] {
  const memberByJira = new Map(
    members
      .filter((member) => member.jiraUsername)
      .map((member) => [member.jiraUsername!.toLowerCase(), member.id])
  );
  const stalledBefore = now - thresholds.stalledIssueDays * DAY_MS;

  const memberOf = (person: SprintIssue["assignee"]) =>
    person?.username
      ? (memberByJira.get(person.username.toLowerCase()) ?? null)
      : null;

  const isPlaceholder = placeholderTest(placeholders);

  const enrich = (issue: SprintIssue): SprintIssue => {
    const since = issue.statusChangedAt ?? issue.updatedAt;
    // An issue given to a Placeholder is nobody's, so everything built on
    // the assignee (workload, the unassigned count, attention) sees none.
    // Who Jira names is kept beside it for the screen to say.
    const placeholder = isPlaceholder(issue.assignee?.username)
      ? issue.assignee
      : null;
    const assignee = placeholder ? null : issue.assignee;
    return {
      ...issue,
      assignee,
      placeholder,
      memberId: memberOf(assignee),
      qaMemberId: memberOf(issue.qa),
      // Work that was started and then went quiet. An issue still waiting
      // to be picked up is not stalled, only not started.
      stalled:
        issue.statusCategory === "in_progress" &&
        since !== null &&
        Date.parse(since) < stalledBefore,
    };
  };

  return sources.map((source) => ({
    ...source,
    openIssues: source.openIssues.map(enrich),
    boards: source.boards.map((board) => ({
      ...board,
      openIssues: board.openIssues.map(enrich),
      backlog: board.backlog.map(enrich),
      activeSprints: board.activeSprints.map((sprint) => ({
        ...sprint,
        issues: sprint.issues.map(enrich),
      })),
      upcomingSprints: board.upcomingSprints.map((sprint) => ({
        ...sprint,
        issues: sprint.issues.map(enrich),
      })),
    })),
  }));
}

/** Whoever holds or tests an issue: a Member, or someone known by name only. */
export type Holder = { memberId: string | null; displayName: string };

export const sameHolder = (a: Holder | null, b: Holder) =>
  a !== null &&
  (b.memberId
    ? a.memberId === b.memberId
    : !a.memberId && a.displayName === b.displayName);

export const assigneeOf = (issue: SprintIssue): Holder | null =>
  issue.assignee
    ? { memberId: issue.memberId, displayName: issue.assignee.displayName }
    : null;

export const qaOf = (issue: SprintIssue): Holder | null =>
  issue.qa
    ? { memberId: issue.qaMemberId, displayName: issue.qa.displayName }
    : null;

/**
 * Shows each board and each sprint of a Project once. A board can be reached
 * through two Jira Sources (a project key and its own board ID), and Jira
 * lists a sprint under every board that can see it; the first place either
 * turns up keeps it. A board left with nothing but repeats is dropped.
 */
export function withoutRepeats(sources: JiraSourceWork[]): JiraSourceWork[] {
  const boardsSeen = new Set<number>();
  const sprintsSeen = new Set<number>();
  const fresh = <S extends { id: number }>(sprints: S[]): S[] =>
    sprints.filter((sprint) => {
      if (sprintsSeen.has(sprint.id)) return false;
      sprintsSeen.add(sprint.id);
      return true;
    });

  return sources.map((source) => ({
    ...source,
    boards: source.boards.flatMap((board): SourceBoard[] => {
      if (boardsSeen.has(board.boardId)) return [];
      boardsSeen.add(board.boardId);
      const had = board.activeSprints.length + board.upcomingSprints.length;
      const activeSprints = fresh(board.activeSprints);
      const upcomingSprints = fresh(board.upcomingSprints);
      if (had > 0 && activeSprints.length + upcomingSprints.length === 0) {
        return [];
      }
      return [{ ...board, activeSprints, upcomingSprints }];
    }),
  }));
}

/**
 * Every issue being worked: active sprints, and open issues without sprints.
 * The Backlog and the sprints ahead are plans, not work under way.
 */
export function currentIssues(sources: JiraSourceWork[]): SprintIssue[] {
  const seen = new Map<string, SprintIssue>();
  for (const source of sources) {
    const issues = [
      ...source.openIssues,
      ...source.boards.flatMap((board) => [
        ...board.openIssues,
        ...board.activeSprints.flatMap((sprint) => sprint.issues),
      ]),
    ];
    for (const issue of issues) {
      if (!seen.has(issue.key)) seen.set(issue.key, issue);
    }
  }
  return [...seen.values()];
}

export const daysSince = (iso: string, now = Date.now()) =>
  Math.floor((now - Date.parse(iso)) / DAY_MS);
