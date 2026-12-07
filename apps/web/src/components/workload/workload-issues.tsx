import { useState } from "react";
import { RepeatIcon, UserRoundIcon, XIcon } from "lucide-react";

import type { SprintIssue, WorkloadIssue } from "@teamwise/contracts";
import { Badge, Button, Checkbox, cn } from "@teamwise/ui";

import { formatDate, plural, timeAgo } from "@/lib/format";
import { usePages } from "@/hooks/use-table";
import { BulkIssueDialog } from "@/components/actions/bulk-issue-actions";
import { IssueActionsMenu } from "@/components/actions/issue-actions";
import { ExternalLink, IssueStatus } from "@/components/dashboard/markers";
import { TablePager } from "@/components/dashboard/table-pager";
import {
  BlockedMarker,
  StalledMarker,
} from "@/components/sprints/issue-markers";
import {
  formatPoints,
  isOpen,
  isOverdue,
  type IssueFamily,
} from "@/components/sprints/sprint-helpers";

import { familiesOf, kindOf } from "./workload-helpers";

/** "Carried over twice": how many closed sprints an issue has been through. */
function CarriedOverMarker({ times }: { times: number }) {
  if (times === 0) return null;
  return (
    <Badge variant="warning">
      <RepeatIcon aria-hidden />
      Carried over
      {times === 1 ? "" : times === 2 ? " twice" : ` ${times} times`}
    </Badge>
  );
}

/**
 * Issues someone holds, tests or has planned, as a list narrow enough for
 * the panel. Each can be ticked, and the ticked ones assigned through the
 * same dialog the Sprints screen has: a story with its Sub-tasks, previewed
 * issue by issue.
 */
export function WorkloadIssues({
  issues,
  everything,
  label,
  qaField,
  hintOf,
  empty,
}: {
  issues: Array<WorkloadIssue>;
  /** Every current issue, for finding the Sub-tasks under a ticked story. */
  everything: Array<SprintIssue>;
  /** Names the list for screen readers, e.g. "Issues Nora Haddad holds". */
  label: string;
  qaField: string | null;
  hintOf?: (memberId: string) => string | null;
  /** Said when there is nothing to list. */
  empty: string;
}) {
  const pages = usePages(issues, 10, "workload-issues");
  // Ticked issues, by key; one a refresh took away is simply not found.
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const [assigning, setAssigning] = useState<Array<IssueFamily> | null>(null);
  const chosen = issues.filter((issue) => ticked.has(issue.key));

  if (issues.length === 0) {
    return <p className="text-muted-foreground text-sm">{empty}</p>;
  }

  return (
    <div className="overflow-hidden rounded-md border">
      {chosen.length > 0 ? (
        <div
          role="toolbar"
          aria-label="Change the selected issues"
          className="bg-muted/50 flex flex-wrap items-center gap-2 border-b px-3 py-2"
        >
          <span className="me-1 text-sm font-medium tabular-nums">
            {chosen.length} selected
          </span>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setAssigning(familiesOf(chosen, everything));
            }}
          >
            <UserRoundIcon data-icon="inline-start" />
            Assign
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="ms-auto"
            onClick={() => {
              setTicked(new Set());
            }}
          >
            <XIcon data-icon="inline-start" />
            Clear
          </Button>
        </div>
      ) : null}
      <ul aria-label={label} className="divide-y">
        {pages.visible.map((issue) => {
          const overdue = isOverdue(issue);
          const done = !isOpen(issue);
          return (
            <li
              key={issue.key}
              data-state={ticked.has(issue.key) ? "selected" : undefined}
              className="data-[state=selected]:bg-muted/50 flex items-start gap-3 px-3 py-2.5"
            >
              <Checkbox
                size="sm"
                className="mt-0.5"
                aria-label={`Select ${issue.key}`}
                checked={ticked.has(issue.key)}
                onCheckedChange={(checked) => {
                  setTicked((current) => {
                    const next = new Set(current);
                    if (checked) next.add(issue.key);
                    else next.delete(issue.key);
                    return next;
                  });
                }}
              />
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <ExternalLink href={issue.url} className="font-mono text-xs">
                    {issue.key}
                  </ExternalLink>
                  <span className="text-muted-foreground text-xs">
                    {kindOf(issue)}
                    {" · "}
                    {issue.sprint?.name ?? issue.projectName}
                  </span>
                </div>
                <p
                  className={cn(
                    "text-sm text-pretty",
                    done && "text-muted-foreground"
                  )}
                >
                  {issue.summary}
                </p>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 empty:hidden">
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
                  {done ? null : (
                    <CarriedOverMarker times={issue.carriedOver} />
                  )}
                  {issue.points === null ? null : (
                    <span className="text-muted-foreground text-xs tabular-nums">
                      {plural(Number(formatPoints(issue.points)), "point")}
                    </span>
                  )}
                  {issue.dueDate ? (
                    <span
                      className={cn(
                        "text-xs",
                        overdue
                          ? "text-warning font-medium"
                          : "text-muted-foreground"
                      )}
                    >
                      Due {formatDate(issue.dueDate)}
                      {overdue ? " (overdue)" : ""}
                    </span>
                  ) : null}
                </div>
              </div>
              <IssueStatus
                status={issue.status}
                category={issue.statusCategory}
                className="shrink-0"
              />
              <IssueActionsMenu issueKey={issue.key} url={issue.url} />
            </li>
          );
        })}
      </ul>
      <TablePager pages={pages} noun="issues" className="px-3" />
      <BulkIssueDialog
        action={assigning ? "assign" : null}
        families={assigning ?? []}
        moveTargets={[]}
        qaField={qaField}
        hintOf={hintOf}
        onClose={(changed) => {
          setAssigning(null);
          // What was ticked has been dealt with.
          if (changed) setTicked(new Set());
        }}
      />
    </div>
  );
}
