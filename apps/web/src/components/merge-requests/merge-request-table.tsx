import { useState } from "react";
import {
  ArrowRightIcon,
  CheckIcon,
  HourglassIcon,
  MessageSquareIcon,
  SparklesIcon,
  UserRoundXIcon,
} from "lucide-react";

import type {
  IssueDirectory,
  MergeRequest,
  MergeRequestSummaryState,
  PersonRef,
} from "@teamwise/contracts";
import {
  Avatar,
  Badge,
  Button,
  cn,
  Spinner,
  StatusTag,
  Table,
  TableBody,
  TableCell,
  TableFilterHead,
  TableHead,
  TableHeader,
  TableRow,
  TableSortHead,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@teamwise/ui";

import { formatAge, formatDateTime, plural, timeAgo } from "@/lib/format";
import {
  summarySubject,
  useAiStatus,
  useMergeRequestSummaries,
} from "@/hooks/api/use-ai";
import { useWritingsUnderWay } from "@/hooks/api/use-writings";
import { useNaming } from "@/hooks/use-naming";
import { useShownReference } from "@/hooks/use-shown-reference";
import {
  byMaybe,
  byText,
  usePages,
  useSort,
  type TableFilters,
} from "@/hooks/use-table";
import { MergeRequestActionsMenu } from "@/components/actions/merge-request-actions";
import {
  ExternalLink,
  IssueKeys,
  Person,
  PipelineStatus,
} from "@/components/dashboard/markers";
import { ColumnFilter } from "@/components/dashboard/table-filters";
import { TablePager } from "@/components/dashboard/table-pager";
import { ENVIRONMENT_MERGE } from "@/components/merge-requests/environment-merge";

import {
  MergeRequestPanel,
  type PanelRequest,
  type PanelTab,
} from "./merge-request-panel";
import {
  STATUS_META,
  STATUSES,
  statusOf,
  titleOf,
  type StatusReading,
} from "./status";

/** Faces shown before the rest are only counted. */
const FACES = 4;

/**
 * Who was asked to review, as faces: a tick on those who approved. Whoever
 * approved without being asked is shown too. The name is in the tooltip, and
 * the status beside it spells out who is still awaited.
 */
function Reviewers({ mergeRequest }: { mergeRequest: MergeRequest }) {
  const approved = new Map(
    mergeRequest.approvals?.approvedBy.map((person) => [
      person.username,
      person,
    ])
  );
  const people: Array<PersonRef> = [
    ...mergeRequest.reviewers,
    ...[...approved.values()].filter(
      (person) =>
        !mergeRequest.reviewers.some(
          ({ username }) => username === person.username
        )
    ),
  ];
  if (people.length === 0) {
    // Nobody to wait for matters on an open Merge Request that is ready.
    return mergeRequest.state === "opened" && !mergeRequest.draft ? (
      <span className="text-warning inline-flex items-center gap-1 font-medium">
        <UserRoundXIcon aria-hidden className="size-3.5 shrink-0" />
        None
      </span>
    ) : (
      <span className="text-muted-foreground">None</span>
    );
  }
  // Only an open Merge Request has its approvals read.
  const known = mergeRequest.approvals !== null;
  return (
    <ul className="flex items-center gap-1">
      {people.slice(0, FACES).map((person) => {
        const ticked = approved.has(person.username);
        const said = !known
          ? person.name
          : `${person.name}: ${ticked ? "approved" : "has not approved"}`;
        return (
          <li key={person.username} className="inline-flex">
            <Tooltip>
              <TooltipTrigger
                render={<span className="relative inline-flex" />}
              >
                <Avatar name={person.name} size="xs" />
                {ticked ? (
                  <span
                    aria-hidden
                    className="bg-success-solid text-primary-foreground ring-card absolute -end-0.5 -bottom-0.5 grid size-3 place-items-center rounded-full ring-1"
                  >
                    <CheckIcon className="size-2" strokeWidth={4} />
                  </span>
                ) : null}
                <span className="sr-only">{said}</span>
              </TooltipTrigger>
              <TooltipContent>{said}</TooltipContent>
            </Tooltip>
          </li>
        );
      })}
      {people.length > FACES ? (
        <li className="text-muted-foreground text-xs tabular-nums">
          +{people.length - FACES}
        </li>
      ) : null}
    </ul>
  );
}

/**
 * The line under a title: which Merge Request it is, where it goes, the
 * issues it names and how much was said on it.
 */
function Facts({
  mergeRequest,
  issues,
  onComments,
}: {
  mergeRequest: MergeRequest;
  issues: IssueDirectory;
  onComments: () => void;
}) {
  const between = mergeRequest.environmentMerge
    ? ENVIRONMENT_MERGE[mergeRequest.environmentMerge]
    : null;
  const shown = useShownReference();
  return (
    <div className="text-muted-foreground flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
      <span
        className="wrap-anywhere tabular-nums"
        title={mergeRequest.reference}
      >
        {shown(mergeRequest.reference)}
      </span>
      {/* An ordinary branch is named for its issue, which the title and the
          chip already give; the tooltip keeps it within reach. */}
      <span
        className="inline-flex items-center gap-1 font-mono"
        title={`${mergeRequest.sourceBranch} into ${mergeRequest.targetBranch}`}
      >
        {between ? (
          <span className="wrap-anywhere">{mergeRequest.sourceBranch}</span>
        ) : null}
        <ArrowRightIcon aria-hidden className="size-3 shrink-0" />
        <span className="sr-only">into</span>
        <span className="text-foreground/80 wrap-anywhere">
          {mergeRequest.targetBranch}
        </span>
      </span>
      {between ? (
        <Tooltip>
          <TooltipTrigger render={<span className="inline-flex" />}>
            <Badge variant="secondary">
              <between.icon aria-hidden />
              {between.label}
            </Badge>
          </TooltipTrigger>
          <TooltipContent>{between.explanation}</TooltipContent>
        </Tooltip>
      ) : null}
      <IssueKeys keys={mergeRequest.issueKeys} issues={issues} max={3} />
      {mergeRequest.comments > 0 ? (
        <Tooltip>
          <TooltipTrigger
            render={
              <button
                type="button"
                onClick={onComments}
                className="hover:text-foreground hover:bg-accent focus-visible:focus-ring -mx-1 inline-flex items-center gap-1 rounded-sm px-1 tabular-nums outline-none"
              />
            }
          >
            <MessageSquareIcon aria-hidden className="size-3.5" />
            {mergeRequest.comments}
            <span className="sr-only">
              {mergeRequest.comments === 1 ? "comment" : "comments"}, read them
            </span>
          </TooltipTrigger>
          <TooltipContent>
            Read the {mergeRequest.comments === 1 ? "comment" : "comments"}
          </TooltipContent>
        </Tooltip>
      ) : null}
    </div>
  );
}

/**
 * The status of an open Merge Request: the tag, which is the whole message,
 * a tooltip where there is more to know, and a mark on the rows whose next
 * move is the reader's own.
 */
function Status({ reading }: { reading: StatusReading }) {
  const tag = (
    <StatusTag tone={STATUS_META[reading.status].tone}>
      {STATUS_META[reading.status].label}
    </StatusTag>
  );
  return (
    <>
      {reading.detail ? (
        <Tooltip>
          <TooltipTrigger render={<span className="inline-flex" />}>
            {tag}
            <span className="sr-only">{reading.detail}</span>
          </TooltipTrigger>
          <TooltipContent>{reading.detail}</TooltipContent>
        </Tooltip>
      ) : (
        tag
      )}
      {reading.mine ? (
        <div className="text-foreground mt-1 ps-2 text-xs font-medium">
          Your turn
        </div>
      ) : null}
    </>
  );
}

/**
 * Opens the AI summaries of a Merge Request, and shows from the row whether
 * there is one to read: nothing yet, one being written, one that is
 * current, or one written before the latest commits.
 */
function SummaryButton({
  mergeRequest,
  state,
  writing,
  onOpen,
}: {
  mergeRequest: MergeRequest;
  state: MergeRequestSummaryState | undefined;
  /** A summary is being written now, wherever it was asked for. */
  writing: boolean;
  onOpen: () => void;
}) {
  const naming = useNaming();
  const reference = useShownReference()(mergeRequest.reference);
  const behind = state?.latest.outdated === true;
  const said = writing
    ? "A summary is being written. Open it to watch."
    : !state
      ? "Summarise with AI"
      : `Summarised ${timeAgo(state.latest.createdAt)} by ${naming(state.latest.ranBy)}${
          behind ? ", before the latest commits" : ". Nothing was pushed since"
        }.`;
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant="outline"
            size="icon-sm"
            className={cn(
              "relative",
              !state
                ? "text-tertiary"
                : behind
                  ? "border-warning-border bg-warning-subtle text-warning-strong"
                  : "border-tertiary-border bg-tertiary-subtle text-tertiary"
            )}
            onClick={onOpen}
          />
        }
      >
        {writing ? <Spinner aria-hidden /> : <SparklesIcon aria-hidden />}
        {state ? (
          // How many summaries there are, worn like an unread count.
          <span
            aria-hidden
            className={cn(
              "text-primary-foreground ring-card text-2xs absolute -end-1.5 -top-1.5 grid h-4 min-w-4 place-items-center rounded-full px-1 leading-none font-bold tabular-nums ring-2",
              behind ? "bg-warning-solid" : "bg-tertiary"
            )}
          >
            {state.runs}
          </span>
        ) : null}
        <span className="sr-only">
          {state
            ? `${plural(state.runs, "AI summary", "AI summaries")} of ${reference}. ${said}`
            : `${said}: ${reference}`}
        </span>
      </TooltipTrigger>
      <TooltipContent className="max-w-xs">{said}</TooltipContent>
    </Tooltip>
  );
}

/** Rows on one page until the lead picks another size. */
const PAGE_SIZE = 20;

/**
 * Side padding of the cells between the first and the last: tighter than the
 * table's own, so the title keeps its width beside six other columns.
 */
const SIDES = "px-2.5";

/**
 * Open or merged Merge Requests, one per row. An open row starts with its
 * status, the one thing it is waiting on. Its comments and its AI summaries
 * open in a panel beside the list.
 */
export function MergeRequestTable<Key extends string>({
  mergeRequests,
  filters,
  issues,
  staleAfterDays,
  state,
  me,
}: {
  /** The rows to show: what the screen's filters and search have left. */
  mergeRequests: Array<MergeRequest>;
  /** The screen's filters, for the headings that filter their column. */
  filters: TableFilters<Key | "status" | "author" | "reviewer">;
  issues: IssueDirectory;
  staleAfterDays: number;
  /** Which list this is: it decides the columns and whether rows act. */
  state: MergeRequest["state"];
  /** The GitLab username of whoever is looking, when known. */
  me: string | null;
}) {
  const open = state === "opened";
  const whenOf = (mergeRequest: MergeRequest) =>
    open
      ? mergeRequest.updatedAt
      : (mergeRequest.mergedAt ?? mergeRequest.updatedAt);
  const tookOf = (mergeRequest: MergeRequest) =>
    Date.parse(whenOf(mergeRequest)) - Date.parse(mergeRequest.createdAt);
  const rankOf = (mergeRequest: MergeRequest) =>
    STATUSES.indexOf(statusOf(mergeRequest).status);
  const { sorted, head } = useSort(mergeRequests, {
    status: (a, b) => rankOf(a) - rankOf(b),
    author: (a, b) => byMaybe(a.author?.name, b.author?.name, byText),
    when: (a, b) => byText(whenOf(a), whenOf(b)),
    took: (a, b) => tookOf(a) - tookOf(b),
  });
  const pages = usePages(sorted, PAGE_SIZE, "merge-requests");
  const { visible } = pages;
  const ai = useAiStatus();
  const withAi = ai.data?.configured === true;
  const summaries = useMergeRequestSummaries(withAi);
  const beingSummarised = useWritingsUnderWay("merge_request_summary");
  const [panel, setPanel] = useState<PanelRequest | null>(null);
  const show = (mergeRequest: MergeRequest, tab: PanelTab) => {
    setPanel({
      target: {
        gitlabProjectId: mergeRequest.gitlabProjectId,
        iid: mergeRequest.iid,
        reference: mergeRequest.reference,
        title: titleOf(mergeRequest),
        url: mergeRequest.url,
      },
      tab,
      // Asking for a summary of one that has none writes the first.
      summarise: tab === "summary",
    });
  };
  return (
    // One box, so a card that spaces its children leaves these together.
    <div>
      <Table
        aria-label={
          open ? "Open Merge Requests" : "Recently merged Merge Requests"
        }
      >
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            {open ? (
              <TableSortHead
                className="ps-(--card-spacing)"
                {...head("status")}
                filter={<ColumnFilter filters={filters} column="status" />}
              >
                Status
              </TableSortHead>
            ) : null}
            <TableHead className={cn(SIDES, !open && "ps-(--card-spacing)")}>
              Merge Request
            </TableHead>
            <TableSortHead
              className={SIDES}
              {...head("author")}
              filter={<ColumnFilter filters={filters} column="author" />}
            >
              Author
            </TableSortHead>
            <TableFilterHead
              className={SIDES}
              filter={<ColumnFilter filters={filters} column="reviewer" />}
            >
              Reviewers
            </TableFilterHead>
            {open ? <TableHead className={SIDES}>Pipeline</TableHead> : null}
            <TableSortHead className={SIDES} {...head("when")}>
              {open ? "Last activity" : "Merged"}
            </TableSortHead>
            {open ? (
              <TableHead className="ps-0 pe-(--card-spacing)">
                <span className="sr-only">Actions</span>
              </TableHead>
            ) : (
              <TableSortHead
                className={cn(SIDES, "pe-(--card-spacing)")}
                {...head("took")}
              >
                Time to merge
              </TableSortHead>
            )}
          </TableRow>
        </TableHeader>
        <TableBody>
          {visible.map((mergeRequest) => {
            const when = whenOf(mergeRequest);
            const reading = open ? statusOf(mergeRequest, me) : null;
            return (
              <TableRow key={mergeRequest.id}>
                {reading ? (
                  <TableCell className="py-3 ps-(--card-spacing) pe-2.5 align-top">
                    <Status reading={reading} />
                  </TableCell>
                ) : null}
                <TableCell
                  className={cn(
                    SIDES,
                    "min-w-64 space-y-1.5 py-3 align-top whitespace-normal",
                    !open && "ps-(--card-spacing)"
                  )}
                >
                  <div className="font-medium text-pretty wrap-anywhere">
                    <ExternalLink href={mergeRequest.url}>
                      {titleOf(mergeRequest)}
                    </ExternalLink>
                  </div>
                  <Facts
                    mergeRequest={mergeRequest}
                    issues={issues}
                    onComments={() => {
                      show(mergeRequest, "comments");
                    }}
                  />
                </TableCell>
                <TableCell className={cn(SIDES, "py-3 align-top")}>
                  {mergeRequest.author ? (
                    <Person name={mergeRequest.author.name} />
                  ) : (
                    <span className="text-muted-foreground">Unknown</span>
                  )}
                </TableCell>
                <TableCell className={cn(SIDES, "py-3 align-top")}>
                  <Reviewers mergeRequest={mergeRequest} />
                </TableCell>
                {open ? (
                  <TableCell className={cn(SIDES, "py-3 align-top")}>
                    {mergeRequest.pipeline ? (
                      <PipelineStatus
                        quiet
                        status={mergeRequest.pipeline.status}
                        url={mergeRequest.pipeline.url}
                      />
                    ) : (
                      <span
                        className="text-muted-foreground"
                        title="No pipeline, or it could not be read"
                      >
                        None
                      </span>
                    )}
                  </TableCell>
                ) : null}
                <TableCell className={cn(SIDES, "py-3 align-top")}>
                  {mergeRequest.stale ? (
                    <Tooltip>
                      <TooltipTrigger
                        render={
                          <span className="text-warning inline-flex items-center gap-1 font-medium" />
                        }
                      >
                        <HourglassIcon aria-hidden className="size-3.5" />
                        <time dateTime={when}>{timeAgo(when)}</time>
                      </TooltipTrigger>
                      <TooltipContent>
                        Stale: no activity for over{" "}
                        {plural(staleAfterDays, "day")}
                      </TooltipContent>
                    </Tooltip>
                  ) : (
                    <time dateTime={when} title={formatDateTime(when)}>
                      {timeAgo(when)}
                    </time>
                  )}
                  {open ? (
                    <div
                      className="text-muted-foreground mt-1 text-xs"
                      title={`Opened ${formatDateTime(mergeRequest.createdAt)}`}
                    >
                      {mergeRequest.stale ? (
                        <span className="text-warning">Stale, </span>
                      ) : null}
                      open {formatAge(mergeRequest.createdAt)}
                    </div>
                  ) : null}
                </TableCell>
                {open ? (
                  <TableCell className="py-2 ps-0 pe-(--card-spacing) align-top">
                    <div className="flex items-center justify-end gap-1.5">
                      {withAi ? (
                        <SummaryButton
                          mergeRequest={mergeRequest}
                          state={summaries.data?.get(mergeRequest.reference)}
                          writing={beingSummarised.has(
                            summarySubject(mergeRequest)
                          )}
                          onOpen={() => {
                            show(mergeRequest, "summary");
                          }}
                        />
                      ) : null}
                      <MergeRequestActionsMenu
                        target={{
                          type: "merge_request",
                          gitlabProjectId: mergeRequest.gitlabProjectId,
                          iid: mergeRequest.iid,
                          reference: mergeRequest.reference,
                        }}
                        url={mergeRequest.url}
                        onSummary={() => {
                          show(mergeRequest, "summary");
                        }}
                      />
                    </div>
                  </TableCell>
                ) : (
                  <TableCell
                    className="text-muted-foreground py-3 ps-2.5 pe-(--card-spacing) align-top tabular-nums"
                    title={`Opened ${formatDateTime(mergeRequest.createdAt)}`}
                  >
                    {formatAge(mergeRequest.createdAt, when)}
                  </TableCell>
                )}
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      <TablePager pages={pages} noun="Merge Requests" />
      <MergeRequestPanel
        request={panel}
        onClose={() => {
          setPanel(null);
        }}
      />
    </div>
  );
}
