import {
  CircleCheckIcon,
  CircleXIcon,
  FlaskConicalIcon,
  PercentIcon,
  TimerIcon,
} from "lucide-react";

import type { TestsView } from "@teamwise/contracts";
import { Metric, MetricLabel, MetricPeriod, MetricValue } from "@teamwise/ui";

import { formatPercent, plural } from "@/lib/format";

import { formatCount, formatTime, summarise } from "./test-helpers";

/** Every Repository together: how many tests, how many fail, how long, how covered. */
export function TestsSummary({ view }: { view: TestsView }) {
  const summary = summarise(view);
  const reporting =
    summary.reporting === summary.repositories
      ? `across ${plural(summary.repositories, "Repository", "Repositories")}`
      : `from ${summary.reporting} of ${plural(summary.repositories, "Repository", "Repositories")}`;

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Metric>
        <MetricLabel>
          <FlaskConicalIcon aria-hidden />
          Tests
        </MetricLabel>
        <MetricValue>{formatCount(summary.tests)}</MetricValue>
        <MetricPeriod>{reporting}</MetricPeriod>
      </Metric>

      <Metric>
        <MetricLabel>
          {summary.failed > 0 ? (
            <CircleXIcon aria-hidden className="text-destructive" />
          ) : (
            <CircleCheckIcon aria-hidden className="text-success" />
          )}
          Failed tests
        </MetricLabel>
        <MetricValue className={summary.failed > 0 ? "text-destructive" : ""}>
          {formatCount(summary.failed)}
        </MetricValue>
        <MetricPeriod>
          {summary.reporting === 0
            ? "No test reports yet"
            : summary.failed > 0
              ? `in ${summary.failing.join(", ")}`
              : `${formatCount(summary.skipped)} skipped`}
        </MetricPeriod>
      </Metric>

      <Metric>
        <MetricLabel>
          <TimerIcon aria-hidden />
          Test time
        </MetricLabel>
        <MetricValue>
          {summary.reporting === 0 ? "None" : formatTime(summary.testSeconds)}
        </MetricValue>
        <MetricPeriod>
          {summary.longest
            ? `longest: ${summary.longest.name}, ${formatTime(summary.longest.value)}`
            : "No times reported"}
        </MetricPeriod>
      </Metric>

      <Metric>
        <MetricLabel>
          <PercentIcon aria-hidden />
          Lowest coverage
        </MetricLabel>
        <MetricValue>
          {summary.lowest ? formatPercent(summary.lowest.value) : "None"}
        </MetricValue>
        <MetricPeriod>
          {summary.lowest ? `in ${summary.lowest.name}` : "Not reported"}
        </MetricPeriod>
      </Metric>
    </div>
  );
}
