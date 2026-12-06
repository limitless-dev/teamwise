import {
  placeholderTest,
  type IssueDirectory,
  type Settings,
} from "@teamwise/contracts";

/**
 * Issues by key as they were collected, with the name of a Placeholder taken
 * off: such an issue reads as unassigned wherever its key turns up.
 */
export function withoutPlaceholders(
  directory: IssueDirectory,
  placeholders: Settings["placeholders"]
): IssueDirectory {
  if (placeholders.length === 0) return directory;
  const isPlaceholder = placeholderTest(placeholders);
  return Object.fromEntries(
    Object.entries(directory).map(([key, issue]) => [
      key,
      isPlaceholder(issue.assigneeUsername)
        ? { ...issue, assignee: null }
        : issue,
    ])
  );
}

/**
 * The name of whoever holds an issue as Jira answered it: nobody when it
 * has no assignee, or only a Placeholder for one.
 */
export function holderName(
  assignee:
    { name?: string | null; displayName?: string | null } | null | undefined,
  placeholders: Settings["placeholders"]
): string | null {
  if (!assignee || placeholderTest(placeholders)(assignee.name)) return null;
  return assignee.displayName ?? null;
}
