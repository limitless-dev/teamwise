import { HourglassIcon } from "lucide-react";

import type { MergeRequest } from "@teamwise/contracts";
import { cn } from "@teamwise/ui";

import { plural } from "@/lib/format";

import { STATUS_META, STATUSES, statusOf } from "./status";

/**
 * Where the open Merge Requests in the table stand: one bar split by status,
 * the held up at the start, with the number behind each part written out
 * beneath it. The table below lists them in the same order.
 */
export function StatusSummary({
  mergeRequests,
  staleAfterDays,
  className,
}: {
  /** The open Merge Requests the table shows. */
  mergeRequests: Array<MergeRequest>;
  staleAfterDays: number;
  className?: string;
}) {
  const counts = new Map(STATUSES.map((status) => [status, 0]));
  for (const mergeRequest of mergeRequests) {
    const { status } = statusOf(mergeRequest);
    counts.set(status, (counts.get(status) ?? 0) + 1);
  }
  const count = (status: (typeof STATUSES)[number]) => counts.get(status) ?? 0;
  const stale = mergeRequests.filter((mergeRequest) => mergeRequest.stale);

  return (
    <div className={cn("space-y-2.5", className)}>
      <div
        role="img"
        aria-label={`By status: ${STATUSES.map(
          (status) => `${count(status)} ${STATUS_META[status].label}`
        ).join(", ")}`}
        className="flex h-2 w-full gap-0.5"
      >
        {STATUSES.filter((status) => count(status) > 0).map((status) => (
          <div
            key={status}
            className={cn("h-full rounded-full", STATUS_META[status].fill)}
            style={{ flexGrow: count(status), flexBasis: 0 }}
          />
        ))}
      </div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 text-xs">
        <ul className="text-muted-foreground flex flex-wrap gap-x-4 gap-y-1">
          {STATUSES.map((status) => (
            <li
              key={status}
              className={cn(
                "inline-flex items-center gap-1.5",
                count(status) === 0 && "opacity-60"
              )}
            >
              <span
                aria-hidden
                className={cn("size-2 rounded-full", STATUS_META[status].fill)}
              />
              <span>
                <span className="text-foreground font-medium tabular-nums">
                  {count(status)}
                </span>{" "}
                {STATUS_META[status].label}
              </span>
            </li>
          ))}
        </ul>
        {stale.length > 0 ? (
          <span
            className="text-warning inline-flex items-center gap-1 font-medium"
            title={`No activity for over ${plural(staleAfterDays, "day")}`}
          >
            <HourglassIcon aria-hidden className="size-3.5" />
            {stale.length} Stale
          </span>
        ) : null}
      </div>
    </div>
  );
}
