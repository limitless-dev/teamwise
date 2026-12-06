import {
  BugIcon,
  CircleCheckIcon,
  FlameIcon,
  GitBranchIcon,
} from "lucide-react";

import type { DebtView } from "@teamwise/contracts";
import { Metric, MetricLabel, MetricPeriod, MetricValue } from "@teamwise/ui";

import { plural } from "@/lib/format";

import { summarise } from "./debt-helpers";

/** Every Repository together: what is open, how much of it breeds bugs, what is in hand. */
export function DebtSummary({ view }: { view: DebtView }) {
  const summary = summarise(view);

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Metric>
        <MetricLabel>
          <FlameIcon
            aria-hidden
            className={summary.open > 0 ? "text-warning" : undefined}
          />
          Open Findings
        </MetricLabel>
        <MetricValue>{summary.open}</MetricValue>
        <MetricPeriod>
          {summary.open === 0
            ? "Nothing stands out in this history"
            : summary.worsened > 0
              ? `${summary.worsened} accepted before and worse since`
              : summary.orphaned > 0
                ? `${summary.orphaned} changed only by people who have left`
                : "files that change often or are full of notes"}
        </MetricPeriod>
      </Metric>

      <Metric>
        <MetricLabel>
          <BugIcon
            aria-hidden
            className={summary.bugProne > 0 ? "text-destructive" : undefined}
          />
          Needed a Fix
        </MetricLabel>
        <MetricValue>{summary.bugProne}</MetricValue>
        <MetricPeriod>
          {summary.bugProne === 0
            ? "No open Finding was touched by a Fix"
            : `${plural(summary.fixes, "Fix", "Fixes")} went into them`}
        </MetricPeriod>
      </Metric>

      <Metric>
        <MetricLabel>
          <CircleCheckIcon aria-hidden className="text-success" />
          In hand
        </MetricLabel>
        <MetricValue>{summary.tracked + summary.accepted}</MetricValue>
        <MetricPeriod>
          {summary.tracked} tracked in Jira, {summary.accepted} accepted
        </MetricPeriod>
      </Metric>

      <Metric>
        <MetricLabel>
          <GitBranchIcon aria-hidden />
          Repositories read
        </MetricLabel>
        <MetricValue>
          {summary.read}
          <span className="text-muted-foreground text-xl font-medium">
            {" "}
            of {summary.repositories}
          </span>
        </MetricValue>
        <MetricPeriod>
          {summary.read < summary.repositories
            ? `${plural(summary.repositories - summary.read, "Repository", "Repositories")} not cloned yet`
            : `the last ${view.windowDays} days of each`}
        </MetricPeriod>
      </Metric>
    </div>
  );
}
