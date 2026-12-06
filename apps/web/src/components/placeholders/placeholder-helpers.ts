import type { SprintIssue, SprintsView } from "@teamwise/contracts";

/** A username as it is stored: no spaces around it and no leading @. */
export const cleanUsername = (typed: string) => typed.trim().replace(/^@+/, "");

/** What the collected issues say of one Placeholder. */
export interface PlaceholderUse {
  /** The name Jira gives them. */
  displayName: string;
  /** Issues not yet done that Jira assigns to them. */
  openIssues: number;
}

/**
 * How each Placeholder is used in what was collected, by lower-case Jira
 * username: sprints under way and ahead, boards without sprints, and the
 * Backlog. An issue reached twice is counted once.
 */
export function placeholderUse(
  view: SprintsView | undefined
): Map<string, PlaceholderUse> {
  const issues = new Map<string, SprintIssue>();
  const add = (list: Array<SprintIssue>) => {
    for (const issue of list) issues.set(issue.key, issue);
  };
  for (const project of view?.projects ?? []) {
    for (const source of project.sources) {
      add(source.openIssues);
      for (const board of source.boards) {
        add(board.openIssues);
        add(board.backlog);
        for (const sprint of board.activeSprints) add(sprint.issues);
        for (const sprint of board.upcomingSprints) add(sprint.issues);
      }
    }
  }

  const use = new Map<string, PlaceholderUse>();
  for (const { placeholder, statusCategory } of issues.values()) {
    if (!placeholder?.username) continue;
    const username = placeholder.username.toLowerCase();
    const known = use.get(username) ?? {
      displayName: placeholder.displayName,
      openIssues: 0,
    };
    if (statusCategory !== "done") known.openIssues += 1;
    use.set(username, known);
  }
  return use;
}
