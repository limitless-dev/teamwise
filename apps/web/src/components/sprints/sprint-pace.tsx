import type { Sprint } from "@teamwise/contracts";

import { plural } from "@/lib/format";

import { formatPoints, sprintPace, sprintTimeLeft } from "./sprint-helpers";

const share = (part: number, whole: number) => `${(part / whole) * 100}%`;

/**
 * One sprint's pace on a single bar: the fill is the work that is done and
 * the mark is where today falls between the sprint's two dates. Work that
 * trails the mark is behind the calendar. Nothing for a sprint without
 * both dates.
 */
export function SprintPace({ sprint }: { sprint: Sprint }) {
  const pace = sprintPace(sprint);
  if (!pace) return null;
  const left = sprintTimeLeft(sprint.endDate);
  const done = `${formatPoints(pace.done)} of ${formatPoints(pace.total)} ${
    pace.total === 1 ? pace.unit : `${pace.unit}s`
  } done`;
  const gone = `${pace.daysGone} of ${plural(pace.days, "day")} gone`;
  return (
    <div className="min-w-0">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-heading truncate text-sm font-medium">
          {sprint.name}
        </span>
        {left ? (
          <span
            className={
              left.overdue
                ? "text-warning shrink-0 text-xs font-medium"
                : "text-muted-foreground shrink-0 text-xs"
            }
          >
            {left.label}
          </span>
        ) : null}
      </div>
      <div
        role="img"
        aria-label={`${done}, ${gone}`}
        className="relative mt-2.5 h-2"
      >
        <div className="bg-muted absolute inset-0 overflow-hidden rounded-full">
          {pace.done > 0 ? (
            <div
              className="bg-success-solid h-full min-w-1 rounded-full"
              style={{ width: share(pace.done, pace.total) }}
            />
          ) : null}
        </div>
        <span
          className="bg-foreground ring-card absolute -inset-y-1 w-0.5 -translate-x-1/2 rounded-full ring-2 rtl:translate-x-1/2"
          style={{ insetInlineStart: share(pace.daysGone, pace.days) }}
        />
      </div>
      <div className="text-muted-foreground mt-2.5 flex flex-wrap justify-between gap-x-4 gap-y-1 text-xs tabular-nums">
        <span className="inline-flex items-center gap-1.5">
          <span
            aria-hidden
            className="bg-success-solid size-2 shrink-0 rounded-full"
          />
          {done}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            aria-hidden
            className="bg-foreground h-3 w-0.5 shrink-0 rounded-full"
          />
          {gone}
        </span>
      </div>
    </div>
  );
}
