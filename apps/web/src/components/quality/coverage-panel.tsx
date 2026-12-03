import { TriangleAlertIcon } from "lucide-react";

import type { Coverage } from "@teamwise/contracts";
import { Metric, MetricChange, MetricPeriod, MetricValue } from "@teamwise/ui";

import { formatDateTime, formatPercent, timeAgo } from "@/lib/format";

import { CoverageSparkline } from "./sparkline";

/** The change against the previous reading, in percentage points. */
function Change({ change }: { change: number }) {
  const points = Math.round(Math.abs(change) * 10) / 10;
  const up = change > 0;
  return (
    <MetricChange trend={up ? "up" : "down"}>
      {up ? "Up" : "Down"} {points} {points === 1 ? "point" : "points"}
    </MetricChange>
  );
}

/** Test coverage of one Repository, as its pipelines report it. */
export function CoveragePanel({ coverage }: { coverage: Coverage | null }) {
  // A change too small to show at one decimal place is no change.
  const moved =
    coverage?.change != null && Math.round(Math.abs(coverage.change) * 10) > 0;
  return (
    <section className="flex min-w-0 flex-col gap-2">
      <h4 className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
        Coverage
      </h4>
      {coverage === null ? (
        <p className="text-muted-foreground text-sm">Not collected yet.</p>
      ) : coverage.problem ? (
        <p className="flex items-start gap-1.5 text-sm text-pretty">
          <TriangleAlertIcon
            aria-hidden
            className="text-warning mt-0.5 size-4 shrink-0"
          />
          <span>{coverage.problem}</span>
        </p>
      ) : coverage.latest === null ? (
        <p className="text-muted-foreground text-sm text-pretty">
          No pipeline on{" "}
          <span className="text-foreground font-mono text-xs">
            {coverage.branch}
          </span>{" "}
          has reported coverage.
        </p>
      ) : (
        <>
          <Metric variant="plain" className="gap-1">
            <MetricValue>{formatPercent(coverage.latest)}</MetricValue>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              {moved ? <Change change={coverage.change ?? 0} /> : null}
              <MetricPeriod>
                {coverage.change === null
                  ? "No earlier reading to compare with"
                  : moved
                    ? "against the previous reading"
                    : "No change since the previous reading"}
              </MetricPeriod>
            </div>
          </Metric>
          <CoverageSparkline points={coverage.points} />
          <p className="text-muted-foreground text-xs">
            Read from{" "}
            <span className="text-foreground font-mono">{coverage.branch}</span>
            {coverage.latestAt ? (
              <>
                ,{" "}
                <time
                  dateTime={coverage.latestAt}
                  title={formatDateTime(coverage.latestAt)}
                >
                  {timeAgo(coverage.latestAt)}
                </time>
              </>
            ) : null}
          </p>
        </>
      )}
    </section>
  );
}
