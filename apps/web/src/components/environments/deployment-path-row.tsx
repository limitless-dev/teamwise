import {
  ArrowRightIcon,
  ChevronDownIcon,
  TriangleAlertIcon,
  Undo2Icon,
} from "lucide-react";

import type { Gap, GapSide, IssueDirectory } from "@teamwise/contracts";
import {
  cn,
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@teamwise/ui";

import { formatDateTime, plural, timeAgo } from "@/lib/format";
import { usePages } from "@/hooks/use-table";
import { IssueKeys } from "@/components/dashboard/markers";
import { TablePager } from "@/components/dashboard/table-pager";

import { waitedFor } from "./gap-summary";
import { GapTicks } from "./gap-ticks";

const AMBER = "text-warning";

/** The commits on one side of a Gap, newest first. */
function CommitTable({ side }: { side: GapSide }) {
  const pages = usePages(side.commits, 10, "commits");
  return (
    <div className="bg-card max-h-[26rem] overflow-y-auto rounded-md border">
      <Table className="text-xs">
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className="h-8 ps-3">Commit</TableHead>
            <TableHead className="h-8">Author</TableHead>
            <TableHead className="h-8">Made</TableHead>
            <TableHead className="h-8 pe-3">SHA</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {pages.visible.map((commit) => (
            <TableRow key={commit.sha}>
              <TableCell className="w-full min-w-56 py-1.5 ps-3 whitespace-normal">
                {commit.title}
              </TableCell>
              <TableCell className="text-muted-foreground py-1.5">
                {commit.author ?? "Unknown"}
              </TableCell>
              <TableCell className="text-muted-foreground py-1.5">
                {commit.at ? (
                  <time dateTime={commit.at} title={formatDateTime(commit.at)}>
                    {timeAgo(commit.at)}
                  </time>
                ) : (
                  "Unknown"
                )}
              </TableCell>
              <TableCell className="text-muted-foreground py-1.5 pe-3 font-mono">
                {commit.shortSha}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <TablePager pages={pages} noun="commits" className="px-3" />
    </div>
  );
}

/** One direction of a Gap, opened up: its commits and what was left out. */
function SideDetail({
  title,
  explanation,
  side,
  other,
  empty,
  issues,
  amber = false,
}: {
  title: string;
  explanation?: string;
  side: GapSide;
  /** Name of the Environment these commits are missing from. */
  other: string;
  /** What to say when this side has no commits. */
  empty: string;
  issues: IssueDirectory;
  amber?: boolean;
}) {
  return (
    <section className="space-y-2">
      <div className="space-y-0.5">
        <h4
          className={cn(
            "flex flex-wrap items-center gap-x-2 text-sm font-medium",
            amber && side.count > 0 && AMBER
          )}
        >
          {title}
          <span className="text-muted-foreground font-normal tabular-nums">
            {plural(side.count, "commit")}
          </span>
        </h4>
        {explanation && side.count > 0 ? (
          <p className="text-muted-foreground text-xs text-pretty">
            {explanation}
          </p>
        ) : null}
      </div>
      {side.count === 0 ? (
        <p className="text-muted-foreground text-xs">{empty}</p>
      ) : (
        <>
          {amber && side.issueKeys.length > 0 ? (
            <IssueKeys keys={side.issueKeys} issues={issues} />
          ) : null}
          <CommitTable side={side} />
        </>
      )}
      {side.commits.length < side.count ? (
        <p className="text-muted-foreground text-xs tabular-nums">
          {side.commits.length === 0
            ? `The ${plural(side.count, "commit")} could not be listed.`
            : `Listing the newest ${side.commits.length} of ${side.count} commits.`}
        </p>
      ) : null}
      {side.mergeCount > 0 ? (
        <p className="text-muted-foreground text-xs tabular-nums">
          Also {plural(side.mergeCount, "merge commit")}, not counted: a merge
          commit carries no change of its own.
        </p>
      ) : null}
      {side.squashedCount > 0 ? (
        <p className="text-muted-foreground text-xs tabular-nums">
          Also {plural(side.squashedCount, "commit")}, not counted: {other}{" "}
          already has{" "}
          {side.squashedCount === 1 ? "its change" : "their changes"} through a
          squashed merge.
        </p>
      ) : null}
    </section>
  );
}

/**
 * One Deployment Path: how many commits wait in the source, how long the
 * oldest has waited, and, kept distinct, any commits that exist only in the
 * target. Opens to list the commits on each side.
 */
export function DeploymentPathRow({
  gap,
  source,
  target,
  issues,
}: {
  gap: Gap;
  /** Names of the two Environments. */
  source: string;
  target: string;
  issues: IssueDirectory;
}) {
  const { ahead, behind } = gap;
  const waiting = ahead?.count ?? 0;
  const onlyInTarget = behind?.count ?? 0;
  const canOpen =
    gap.problem === null &&
    waiting +
      onlyInTarget +
      (ahead?.mergeCount ?? 0) +
      (behind?.mergeCount ?? 0) +
      (ahead?.squashedCount ?? 0) +
      (behind?.squashedCount ?? 0) >
      0;

  const summary = (
    <>
      <span className="flex w-44 shrink-0 flex-wrap items-center gap-x-1.5 font-medium">
        {source}
        <ArrowRightIcon
          aria-label="to"
          className="text-muted-foreground size-3.5 shrink-0"
        />
        {target}
      </span>
      {gap.problem !== null ? (
        <span className="text-muted-foreground flex min-w-0 flex-1 items-start gap-1.5">
          <TriangleAlertIcon
            aria-hidden
            className="text-warning mt-0.5 size-3.5 shrink-0"
          />
          <span className="text-pretty">{gap.problem}</span>
        </span>
      ) : (
        <>
          <GapTicks
            count={waiting}
            className="text-foreground/60 hidden @2xl:block"
          />
          <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1">
            {ahead === null ? (
              <span className="text-muted-foreground">Not measured</span>
            ) : waiting === 0 ? (
              <span className="text-muted-foreground">Nothing waiting</span>
            ) : (
              <span>
                <span className="font-medium tabular-nums">
                  {plural(waiting, "commit")} waiting
                </span>
                {ahead.oldestAt ? (
                  <span className="text-muted-foreground">
                    , oldest for {waitedFor(ahead.oldestAt)}
                  </span>
                ) : null}
              </span>
            )}
            {onlyInTarget > 0 ? (
              <span
                className={cn(
                  "border-warning-border bg-warning-subtle inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-xs font-medium tabular-nums",
                  AMBER
                )}
              >
                <Undo2Icon aria-hidden className="size-3.5 shrink-0" />
                {plural(onlyInTarget, "commit")} only in {target}
              </span>
            ) : null}
          </span>
        </>
      )}
    </>
  );

  const keys =
    gap.problem === null && ahead && ahead.issueKeys.length > 0 ? (
      <span className="ms-8 @5xl:ms-0 @5xl:shrink-0">
        <IssueKeys keys={ahead.issueKeys} issues={issues} max={3} />
      </span>
    ) : null;

  if (!canOpen) {
    return (
      <li className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5">
        <span className="flex min-w-0 grow basis-full items-center gap-x-4 ps-8 @5xl:basis-0">
          {summary}
        </span>
        {keys}
      </li>
    );
  }

  return (
    <Collapsible render={<li />}>
      <div className="hover:bg-accent flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5 transition-colors">
        <CollapsibleTrigger className="group focus-visible:focus-ring flex min-w-0 grow basis-full cursor-pointer items-center gap-x-4 rounded-sm text-start outline-none @5xl:basis-0">
          <ChevronDownIcon
            aria-hidden
            className="size-4 shrink-0 transition-transform duration-300 group-data-[panel-open]:rotate-180"
          />
          {summary}
        </CollapsibleTrigger>
        {keys}
      </div>
      <CollapsibleContent>
        <div className="bg-muted/30 space-y-4 border-t px-4 py-3 sm:ps-12">
          {ahead ? (
            <SideDetail
              title={`Waiting in ${source}, not yet in ${target}`}
              side={ahead}
              other={target}
              empty={`Everything in ${source} is already in ${target}.`}
              issues={issues}
            />
          ) : null}
          {behind &&
          behind.count + behind.mergeCount + behind.squashedCount > 0 ? (
            <SideDetail
              amber
              title={`Only in ${target}, not in ${source}`}
              explanation={`Commits made on ${target} that ${source} does not have, such as a hotfix that was never merged down.`}
              side={behind}
              other={source}
              empty={`No commit with a change of its own exists only in ${target}.`}
              issues={issues}
            />
          ) : null}
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}
