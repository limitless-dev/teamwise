import {
  CircleCheckIcon,
  CircleSlashIcon,
  ScanSearchIcon,
  ShieldAlertIcon,
} from "lucide-react";

import type { VulnerabilitiesView } from "@teamwise/contracts";
import { Metric, MetricLabel, MetricPeriod, MetricValue } from "@teamwise/ui";

import { plural } from "@/lib/format";

import { summarise } from "./vulnerability-helpers";

/**
 * Every Repository together: what is still open and how bad, against what
 * has been resolved or dismissed.
 */
export function VulnerabilitiesSummary({
  view,
}: {
  view: VulnerabilitiesView;
}) {
  const summary = summarise(view);
  const worst = summary.critical + summary.high;

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Metric>
        <MetricLabel>
          <ShieldAlertIcon
            aria-hidden
            className={worst > 0 ? "text-destructive" : undefined}
          />
          Open
        </MetricLabel>
        <MetricValue className={worst > 0 ? "text-destructive" : undefined}>
          {summary.open}
        </MetricValue>
        <MetricPeriod>
          {summary.open === 0
            ? "Nothing waits to be dealt with"
            : worst === 0
              ? "none of them critical or high"
              : `${summary.critical} critical and ${summary.high} high among them`}
        </MetricPeriod>
      </Metric>

      <Metric>
        <MetricLabel>
          <CircleCheckIcon aria-hidden className="text-success" />
          Resolved
        </MetricLabel>
        <MetricValue>{summary.resolved}</MetricValue>
        <MetricPeriod>no longer found by scanning</MetricPeriod>
      </Metric>

      <Metric>
        <MetricLabel>
          <CircleSlashIcon aria-hidden />
          Dismissed
        </MetricLabel>
        <MetricValue>{summary.dismissed}</MetricValue>
        <MetricPeriod>judged not to need a fix</MetricPeriod>
      </Metric>

      <Metric>
        <MetricLabel>
          <ScanSearchIcon aria-hidden />
          Repositories read
        </MetricLabel>
        <MetricValue>
          {summary.scanned}
          <span className="text-muted-foreground text-xl font-medium">
            {" "}
            of {summary.repositories}
          </span>
        </MetricValue>
        <MetricPeriod>
          {summary.scanned < summary.repositories
            ? `${plural(summary.repositories - summary.scanned, "Repository", "Repositories")} gave no reading yet`
            : "A clean reading also shows when scanning does not run"}
        </MetricPeriod>
      </Metric>
    </div>
  );
}
