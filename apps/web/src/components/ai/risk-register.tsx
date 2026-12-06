import type { CSSProperties } from "react";
import { CornerDownRightIcon } from "lucide-react";

import type { AiReference, Sprint, SprintIssue } from "@teamwise/contracts";
import { cn, Skeleton } from "@teamwise/ui";

import { formatDate, plural, timeAgo } from "@/lib/format";
import {
  ExternalLink,
  IssueStatus,
  Person,
} from "@/components/dashboard/markers";
import {
  BlockedMarker,
  StalledMarker,
  UnassignedMarker,
} from "@/components/sprints/issue-markers";
import { isOverdue, sprintPace } from "@/components/sprints/sprint-helpers";
import { SprintPace } from "@/components/sprints/sprint-pace";

import { AiText } from "./ai-text";
import {
  evidenceFor,
  type Evidence,
  type Risk,
  type RiskReading,
} from "./risks";

/*
 * The register is a grid of three columns: the rank on its rail, what the
 * model reads into the sprint, and the issues it names as teamwise collected
 * them. Under 48rem of room the third column folds in below the second.
 */
const ROW =
  "grid grid-cols-[1.75rem_minmax(0,1fr)] gap-x-3 @3xl/risks:grid-cols-[1.75rem_minmax(0,1fr)_minmax(0,26rem)]";

/** What has just been written comes in from the top, a risk at a time. */
function arriving(fresh: boolean, order: number) {
  return {
    className: fresh
      ? "animate-in fade-in-0 slide-in-from-bottom-2 fill-mode-both duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:animate-none"
      : undefined,
    style: fresh
      ? ({ animationDelay: `${order * 90}ms` } satisfies CSSProperties)
      : undefined,
  };
}

/** An issue a risk names, as it stands in Jira now. */
function CollectedIssue({ issue }: { issue: SprintIssue }) {
  const done = issue.statusCategory === "done";
  const overdue = isOverdue(issue);
  return (
    <li className="min-w-0 space-y-1.5">
      <p className="flex min-w-0 items-baseline gap-2 text-sm">
        <ExternalLink
          href={issue.url}
          className="text-link hover:text-link-hover focus-visible:focus-ring shrink-0 rounded-sm font-mono text-xs font-medium outline-none"
        >
          {issue.key}
        </ExternalLink>
        <span
          className={cn("truncate", done && "text-muted-foreground")}
          title={issue.summary}
        >
          {issue.summary}
        </span>
      </p>
      <div className="text-paragraph flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs">
        <IssueStatus
          status={issue.status}
          category={issue.statusCategory}
          className="text-xs"
        />
        {issue.assignee ? (
          <Person name={issue.assignee.displayName} className="gap-1.5" />
        ) : (
          <UnassignedMarker placeholder={issue.placeholder?.displayName} />
        )}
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
        {issue.dueDate && !done ? (
          <span
            className={cn(
              overdue ? "text-warning font-medium" : "text-muted-foreground"
            )}
          >
            Due {formatDate(issue.dueDate)}
            {overdue ? " (overdue)" : ""}
          </span>
        ) : null}
      </div>
    </li>
  );
}

/** A Merge Request, or an issue this screen does not hold: its name and title. */
function CollectedReference({ reference }: { reference: AiReference }) {
  return (
    <li className="flex min-w-0 items-baseline gap-2 text-sm">
      <ExternalLink
        href={reference.url}
        className="text-link hover:text-link-hover focus-visible:focus-ring shrink-0 rounded-sm font-mono text-xs font-medium outline-none"
      >
        {reference.text}
      </ExternalLink>
      {reference.title ? (
        <span className="truncate" title={reference.title}>
          {reference.title}
        </span>
      ) : null}
    </li>
  );
}

function Collected({ evidence }: { evidence: Array<Evidence> }) {
  if (evidence.length === 0) {
    return (
      <p className="text-muted-foreground hidden text-xs @3xl/risks:block">
        Names no issue teamwise collected.
      </p>
    );
  }
  return (
    <>
      <p className="text-muted-foreground mb-2 text-xs font-medium @3xl/risks:sr-only">
        As collected
      </p>
      <ul className="space-y-3.5">
        {evidence.map(({ reference, issue }) =>
          issue ? (
            <CollectedIssue key={reference.text} issue={issue} />
          ) : (
            <CollectedReference key={reference.text} reference={reference} />
          )
        )}
      </ul>
    </>
  );
}

function RiskRow({
  risk,
  rank,
  last,
  evidence,
  references,
  fresh,
}: {
  risk: Risk;
  rank: number;
  last: boolean;
  evidence: Array<Evidence>;
  references: ReadonlyArray<AiReference>;
  fresh: boolean;
}) {
  const reveal = arriving(fresh, rank);
  return (
    <li className={cn(ROW, reveal.className)} style={reveal.style}>
      <div className="relative">
        {last ? null : (
          <span
            aria-hidden
            className="bg-tertiary-border absolute start-1/2 top-7 -bottom-0 w-px -translate-x-1/2 rtl:translate-x-1/2"
          />
        )}
        <span
          className={cn(
            "relative flex size-7 items-center justify-center rounded-full text-xs font-semibold tabular-nums",
            // The first is the one the model called most serious.
            rank === 1
              ? "bg-tertiary text-card"
              : "border-tertiary-border bg-card text-tertiary border"
          )}
        >
          <span className="sr-only">Risk </span>
          {rank}
        </span>
      </div>

      <div className={cn("min-w-0 pt-0.5", !last && "pb-7")}>
        {risk.title ? (
          <AiText
            content={risk.title}
            references={references}
            className="text-heading mb-1 text-base leading-snug font-semibold text-pretty"
          />
        ) : null}
        {risk.detail ? (
          <AiText
            content={risk.detail}
            references={references}
            className="text-paragraph max-w-[68ch] text-pretty"
          />
        ) : null}
        {risk.more.length > 0 ? (
          <AiText
            content={risk.more.map((line) => `- ${line}`).join("\n")}
            references={references}
            className="text-paragraph mt-2 max-w-[68ch]"
          />
        ) : null}
        {risk.nextStep ? (
          <div className="bg-tertiary-subtle mt-3 flex max-w-[68ch] gap-2.5 rounded-md px-3 py-2">
            <CornerDownRightIcon
              aria-hidden
              className="text-tertiary mt-0.5 size-4 shrink-0"
            />
            <AiText
              content={`**Next step:** ${risk.nextStep}`}
              references={references}
              className="min-w-0 text-pretty"
            />
          </div>
        ) : null}
        <div className="mt-4 @3xl/risks:hidden">
          <Collected evidence={evidence} />
        </div>
      </div>

      <div
        className={cn(
          "ms-3 hidden min-w-0 border-s ps-6 pt-1 @3xl/risks:block",
          !last && "pb-7"
        )}
      >
        <Collected evidence={evidence} />
      </div>
    </li>
  );
}

/**
 * Risk notes drawn as a register: the model's verdict on the sprint, then
 * each risk in the order it ranked them, with its next step. Beside the
 * verdict is each sprint's pace, and beside every risk the issues it names,
 * as teamwise collected them, so what the model says and what Jira says are
 * never one column.
 */
export function RiskRegister({
  reading,
  references,
  issues,
  sprints,
  fresh = false,
}: {
  reading: RiskReading;
  references: ReadonlyArray<AiReference>;
  issues: ReadonlyMap<string, SprintIssue>;
  /** The Project's active sprints, for the pace beside the verdict. */
  sprints: ReadonlyArray<Sprint>;
  /** True when the notes were written a moment ago, on this screen. */
  fresh?: boolean;
}) {
  const { verdict, risks, closing } = reading;
  const opening = arriving(fresh, 0);
  const paced = sprints.filter((sprint) => sprintPace(sprint) !== null);
  return (
    <div className="@container/risks">
      <div
        className={cn(ROW, "gap-y-5", opening.className)}
        style={opening.style}
      >
        {verdict ? (
          <AiText
            content={verdict}
            references={references}
            className="text-heading col-span-2 max-w-[52ch] text-xl leading-snug font-medium text-balance"
          />
        ) : null}
        {paced.length > 0 ? (
          <div className="col-span-2 max-w-md space-y-4 @3xl/risks:col-span-1 @3xl/risks:col-start-3 @3xl/risks:ms-3 @3xl/risks:max-w-none @3xl/risks:ps-6 @3xl/risks:pt-1">
            {paced.map((sprint) => (
              <SprintPace key={sprint.id} sprint={sprint} />
            ))}
          </div>
        ) : null}
      </div>

      {risks.length > 0 ? (
        <>
          <div
            className={cn(
              ROW,
              "text-muted-foreground mt-6 mb-4 items-end border-b pb-2 text-xs font-medium",
              opening.className
            )}
            style={opening.style}
          >
            <p className="col-span-2">
              {plural(risks.length, "risk")}
              {risks.length > 1 ? ", the most serious first" : ""}
            </p>
            <p className="ms-3 hidden ps-6 @3xl/risks:block">
              The issues named, as collected
            </p>
          </div>
          <ol>
            {risks.map((risk, index) => (
              <RiskRow
                // The order is the model's and the list is never edited.
                key={index}
                risk={risk}
                rank={index + 1}
                last={index === risks.length - 1}
                evidence={evidenceFor(risk, references, issues)}
                references={references}
                fresh={fresh}
              />
            ))}
          </ol>
        </>
      ) : null}

      {closing ? (
        <AiText
          content={closing}
          references={references}
          className="text-paragraph mt-5 max-w-[68ch]"
        />
      ) : null}
    </div>
  );
}

/** The register's outline, shown while a model is writing it. */
export function RiskRegisterSkeleton() {
  return (
    <div className="@container/risks" aria-hidden>
      <div className="max-w-[52ch] space-y-2.5">
        <Skeleton className="h-6 w-full" />
        <Skeleton className="h-6 w-3/5" />
      </div>
      <div className="mt-6 mb-4 border-b pb-2">
        <Skeleton className="h-4 w-40" />
      </div>
      {[0, 1, 2].map((row) => (
        <div key={row} className={cn(ROW, "pb-7 last:pb-0")}>
          <Skeleton className="size-7 rounded-full" />
          <div className="space-y-2 pt-1">
            <Skeleton className="h-5 w-48" />
            <Skeleton className="h-4 w-full max-w-[68ch]" />
            <Skeleton className="h-4 w-2/3 max-w-[44ch]" />
          </div>
          <div className="ms-3 hidden space-y-2 border-s ps-6 pt-1 @3xl/risks:block">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-1/2" />
          </div>
        </div>
      ))}
    </div>
  );
}
