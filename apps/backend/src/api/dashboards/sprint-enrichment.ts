import type {
  JiraSourceWork,
  SprintIssue,
  ThresholdSettings,
} from "@teamwise/contracts";

import type { WorkspaceMember } from "../../collect/workspace";

const DAY_MS = 86_400_000;

/**
 * Adds what depends on the current settings to collected sprint issues:
 * which Member an assignee is, and whether the issue has stalled.
 */
export function enrichSources(
  sources: JiraSourceWork[],
  members: WorkspaceMember[],
  thresholds: ThresholdSettings,
  now = Date.now()
): JiraSourceWork[] {
  const memberByJira = new Map(
    members
      .filter((member) => member.jiraUsername)
      .map((member) => [member.jiraUsername!.toLowerCase(), member.id])
  );
  const stalledBefore = now - thresholds.stalledIssueDays * DAY_MS;

  const enrich = (issue: SprintIssue): SprintIssue => {
    const since = issue.statusChangedAt ?? issue.updatedAt;
    return {
      ...issue,
      memberId: issue.assignee?.username
        ? (memberByJira.get(issue.assignee.username.toLowerCase()) ?? null)
        : null,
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
      activeSprints: board.activeSprints.map((sprint) => ({
        ...sprint,
        issues: sprint.issues.map(enrich),
      })),
    })),
  }));
}

/** Every issue being worked: active sprints, and open issues without sprints. */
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
