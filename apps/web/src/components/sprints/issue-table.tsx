import type { SprintIssue } from "@teamwise/contracts";
import {
  cn,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableSortHead,
} from "@teamwise/ui";

import { formatDate, timeAgo } from "@/lib/format";
import { byMaybe, byText, useSort } from "@/hooks/use-table";
import { IssueActionsMenu } from "@/components/actions/issue-actions";
import {
  ExternalLink,
  IssueStatus,
  Person,
} from "@/components/dashboard/markers";

import {
  BlockedMarker,
  StalledMarker,
  UnassignedMarker,
} from "./issue-markers";
import { formatPoints, isOverdue, sortIssues } from "./sprint-helpers";

/** The issues of a sprint or of a board without sprints, open work first. */
export function IssueTable({
  issues,
  label,
}: {
  issues: Array<SprintIssue>;
  /** Names the table for screen readers, e.g. "Issues in Atlas Sprint 42". */
  label: string;
}) {
  // Open work first is the order the table starts in and returns to.
  const { sorted, head } = useSort(sortIssues(issues), {
    key: (a, b) => byText(a.key, b.key),
    status: (a, b) => byText(a.status, b.status),
    assignee: (a, b) =>
      byMaybe(a.assignee?.displayName, b.assignee?.displayName, byText),
    points: (a, b) => byMaybe(a.points, b.points, (x, y) => x - y),
    due: (a, b) => byMaybe(a.dueDate, b.dueDate, byText),
  });
  // A column nobody has anything in is left out, so the rest get the room.
  const hasPoints = issues.some((issue) => issue.points !== null);
  const hasFlags = issues.some(
    (issue) =>
      issue.stalled || (issue.blocked && issue.statusCategory !== "done")
  );
  const hasDue = issues.some((issue) => issue.dueDate !== null);

  return (
    <Table aria-label={label}>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableSortHead className="ps-(--card-spacing)" {...head("key")}>
            Key
          </TableSortHead>
          <TableHead>Summary</TableHead>
          <TableHead>Type</TableHead>
          <TableSortHead {...head("status")}>Status</TableSortHead>
          <TableSortHead {...head("assignee")}>Assignee</TableSortHead>
          {hasPoints ? (
            <TableSortHead className="text-end" {...head("points")}>
              Points
            </TableSortHead>
          ) : null}
          {hasFlags ? <TableHead>Flags</TableHead> : null}
          {hasDue ? <TableSortHead {...head("due")}>Due</TableSortHead> : null}
          <TableHead className="pe-(--card-spacing)">
            <span className="sr-only">Actions</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {sorted.map((issue) => {
          const done = issue.statusCategory === "done";
          const overdue = isOverdue(issue);
          return (
            <TableRow key={issue.key}>
              <TableCell className="ps-(--card-spacing) font-mono text-xs">
                <ExternalLink href={issue.url}>{issue.key}</ExternalLink>
              </TableCell>
              <TableCell
                className={cn(
                  "min-w-56 text-pretty whitespace-normal",
                  done && "text-muted-foreground"
                )}
              >
                {issue.summary}
              </TableCell>
              <TableCell className="text-muted-foreground text-xs">
                {issue.type ?? ""}
              </TableCell>
              <TableCell>
                <IssueStatus
                  status={issue.status}
                  category={issue.statusCategory}
                />
              </TableCell>
              <TableCell>
                {issue.assignee ? (
                  <Person name={issue.assignee.displayName} />
                ) : (
                  <UnassignedMarker />
                )}
              </TableCell>
              {hasPoints ? (
                <TableCell className="text-end tabular-nums">
                  {issue.points === null ? (
                    <span className="text-muted-foreground">
                      <span aria-hidden>·</span>
                      <span className="sr-only">No points</span>
                    </span>
                  ) : (
                    formatPoints(issue.points)
                  )}
                </TableCell>
              ) : null}
              {hasFlags ? (
                <TableCell>
                  <span className="flex gap-1">
                    {issue.blocked && !done ? <BlockedMarker /> : null}
                    {issue.stalled ? (
                      <StalledMarker
                        detail={
                          issue.statusChangedAt
                            ? `Status last changed ${timeAgo(issue.statusChangedAt)}`
                            : null
                        }
                      />
                    ) : null}
                  </span>
                </TableCell>
              ) : null}
              {hasDue ? (
                <TableCell className="text-xs">
                  {issue.dueDate ? (
                    <span
                      className={cn(
                        overdue
                          ? "text-warning font-medium"
                          : "text-muted-foreground"
                      )}
                    >
                      {formatDate(issue.dueDate)}
                      {overdue ? " (overdue)" : ""}
                    </span>
                  ) : null}
                </TableCell>
              ) : null}
              <TableCell className="pe-(--card-spacing) text-end">
                <IssueActionsMenu issueKey={issue.key} url={issue.url} />
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
