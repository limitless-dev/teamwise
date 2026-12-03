import {
  ArrowRightIcon,
  ArrowUpFromLineIcon,
  HourglassIcon,
  MessageSquareIcon,
  PencilLineIcon,
  TriangleAlertIcon,
  UserRoundXIcon,
} from "lucide-react";

import type { IssueDirectory, MergeRequest } from "@teamwise/contracts";
import {
  Badge,
  cn,
  Pagination,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableSortHead,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@teamwise/ui";

import { formatDateTime, plural, timeAgo } from "@/lib/format";
import { byMaybe, byText, usePages, useSort } from "@/hooks/use-table";
import { MergeRequestActionsMenu } from "@/components/actions/merge-request-actions";
import {
  ExternalLink,
  IssueKeys,
  Person,
} from "@/components/dashboard/markers";

function Markers({
  mergeRequest,
  staleAfterDays,
}: {
  mergeRequest: MergeRequest;
  staleAfterDays: number;
}) {
  return (
    <>
      {mergeRequest.draft ? (
        <Badge variant="secondary" className="text-muted-foreground">
          <PencilLineIcon aria-hidden />
          Draft
        </Badge>
      ) : null}
      {mergeRequest.stale ? (
        <Tooltip>
          <TooltipTrigger render={<span className="inline-flex" />}>
            <Badge variant="warning">
              <HourglassIcon aria-hidden />
              Stale
            </Badge>
          </TooltipTrigger>
          <TooltipContent>
            No activity for over {plural(staleAfterDays, "day")}
          </TooltipContent>
        </Tooltip>
      ) : null}
      {mergeRequest.hasConflicts ? (
        <Badge variant="destructive">
          <TriangleAlertIcon aria-hidden />
          Conflicts
        </Badge>
      ) : null}
      {mergeRequest.isPromotion ? (
        <Tooltip>
          <TooltipTrigger render={<span className="inline-flex" />}>
            <Badge variant="secondary">
              <ArrowUpFromLineIcon aria-hidden />
              Promotion
            </Badge>
          </TooltipTrigger>
          <TooltipContent>
            Merges one Environment branch into another
          </TooltipContent>
        </Tooltip>
      ) : null}
    </>
  );
}

function Reviewers({ mergeRequest }: { mergeRequest: MergeRequest }) {
  if (mergeRequest.reviewers.length > 0) {
    return (
      <ul className="space-y-1">
        {mergeRequest.reviewers.map((reviewer) => (
          <li key={reviewer.username}>
            <Person name={reviewer.name} />
          </li>
        ))}
      </ul>
    );
  }
  // Nobody to wait for matters on an open Merge Request that is ready.
  if (mergeRequest.state === "opened" && !mergeRequest.draft) {
    return (
      <span className="text-warning inline-flex items-center gap-1 font-medium whitespace-nowrap">
        <UserRoundXIcon aria-hidden className="size-3.5 shrink-0" />
        No reviewer
      </span>
    );
  }
  return <span className="text-muted-foreground">None</span>;
}

/** Rows on one page; a longer list gets pagination under the table. */
const PAGE_SIZE = 20;

/** Open or merged Merge Requests, one per row. */
export function MergeRequestTable({
  mergeRequests,
  issues,
  staleAfterDays,
  state,
}: {
  mergeRequests: Array<MergeRequest>;
  issues: IssueDirectory;
  staleAfterDays: number;
  /** Which list this is: it decides the time shown and whether rows act. */
  state: MergeRequest["state"];
}) {
  const open = state === "opened";
  const whenOf = (mergeRequest: MergeRequest) =>
    open
      ? mergeRequest.updatedAt
      : (mergeRequest.mergedAt ?? mergeRequest.updatedAt);
  const { sorted, head } = useSort(mergeRequests, {
    author: (a, b) => byMaybe(a.author?.name, b.author?.name, byText),
    when: (a, b) => byText(whenOf(a), whenOf(b)),
    comments: (a, b) => a.comments - b.comments,
  });
  const { visible, page, count, setPage } = usePages(sorted, PAGE_SIZE);
  return (
    <>
      <Table
        aria-label={
          open ? "Open Merge Requests" : "Recently merged Merge Requests"
        }
      >
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className="ps-(--card-spacing)">Merge Request</TableHead>
            <TableSortHead {...head("author")}>Author</TableSortHead>
            <TableHead>Reviewers</TableHead>
            <TableSortHead {...head("when")}>
              {open ? "Updated" : "Merged"}
            </TableSortHead>
            <TableSortHead
              className={cn("text-end", !open && "pe-(--card-spacing)")}
              {...head("comments")}
            >
              Comments
            </TableSortHead>
            {open ? (
              <TableHead className="pe-(--card-spacing)">
                <span className="sr-only">Actions</span>
              </TableHead>
            ) : null}
          </TableRow>
        </TableHeader>
        <TableBody>
          {visible.map((mergeRequest) => {
            const when = whenOf(mergeRequest);
            const marked =
              mergeRequest.draft ||
              mergeRequest.stale ||
              mergeRequest.hasConflicts ||
              mergeRequest.isPromotion ||
              mergeRequest.issueKeys.length > 0;
            return (
              <TableRow key={mergeRequest.id} className="align-top">
                <TableCell className="min-w-72 space-y-1.5 py-3 ps-(--card-spacing) align-top whitespace-normal">
                  <div className="font-medium text-pretty wrap-anywhere">
                    <ExternalLink href={mergeRequest.url}>
                      {mergeRequest.title}
                    </ExternalLink>
                  </div>
                  <div className="text-muted-foreground flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-xs">
                    <span className="wrap-anywhere">
                      {mergeRequest.reference}
                    </span>
                    <span className="inline-flex flex-wrap items-center gap-1">
                      <span className="wrap-anywhere">
                        {mergeRequest.sourceBranch}
                      </span>
                      <ArrowRightIcon
                        aria-label="into"
                        className="size-3 shrink-0"
                      />
                      <span className="text-foreground/80 wrap-anywhere">
                        {mergeRequest.targetBranch}
                      </span>
                    </span>
                  </div>
                  {marked ? (
                    <div className="flex flex-wrap items-center gap-1">
                      <Markers
                        mergeRequest={mergeRequest}
                        staleAfterDays={staleAfterDays}
                      />
                      <IssueKeys
                        keys={mergeRequest.issueKeys}
                        issues={issues}
                      />
                    </div>
                  ) : null}
                </TableCell>
                <TableCell className="py-3 align-top">
                  {mergeRequest.author ? (
                    <Person name={mergeRequest.author.name} />
                  ) : (
                    <span className="text-muted-foreground">Unknown</span>
                  )}
                </TableCell>
                <TableCell className="py-3 align-top">
                  <Reviewers mergeRequest={mergeRequest} />
                </TableCell>
                <TableCell className="text-muted-foreground py-3 align-top">
                  <time dateTime={when} title={formatDateTime(when)}>
                    {timeAgo(when)}
                  </time>
                </TableCell>
                <TableCell
                  className={cn(
                    "py-3 text-end align-top",
                    !open && "pe-(--card-spacing)"
                  )}
                >
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 tabular-nums",
                      mergeRequest.comments === 0 && "text-muted-foreground"
                    )}
                  >
                    <MessageSquareIcon aria-hidden className="size-3.5" />
                    {mergeRequest.comments}
                  </span>
                </TableCell>
                {open ? (
                  <TableCell className="py-2 pe-(--card-spacing) text-end align-top">
                    <MergeRequestActionsMenu
                      target={{
                        type: "merge_request",
                        gitlabProjectId: mergeRequest.gitlabProjectId,
                        iid: mergeRequest.iid,
                        reference: mergeRequest.reference,
                      }}
                      url={mergeRequest.url}
                    />
                  </TableCell>
                ) : null}
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      {count > 1 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t px-(--card-spacing) py-3">
          <span className="text-muted-foreground text-sm tabular-nums">
            {(page - 1) * PAGE_SIZE + 1} to{" "}
            {Math.min(page * PAGE_SIZE, sorted.length)} of {sorted.length}
          </span>
          <Pagination page={page} count={count} onPageChange={setPage} />
        </div>
      ) : null}
    </>
  );
}
