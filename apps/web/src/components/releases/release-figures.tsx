import {
  GitCommitHorizontalIcon,
  HistoryIcon,
  RepeatIcon,
  TagIcon,
} from "lucide-react";

import type { RepositoryReleases } from "@teamwise/contracts";
import {
  Metric,
  MetricChange,
  MetricLabel,
  MetricPeriod,
  MetricValue,
} from "@teamwise/ui";

import { plural } from "@/lib/format";
import { waitedFor } from "@/components/environments/gap-summary";

import {
  waitingForRelease,
  type Period,
  type ReleaseStatistics,
} from "./release-stats";
import { sayDays, sayDayYear, sayRate } from "./release-words";

/**
 * The four figures above the Releases screen: how many were made in the
 * period, how far apart, how long ago the last one was, and what is waiting
 * for the next. The last two are about now, whatever the period.
 */
export function ReleaseFigures({
  statistics,
  period,
  repositories,
}: {
  statistics: ReleaseStatistics;
  period: Period;
  repositories: Array<RepositoryReleases>;
}) {
  const { count, previous, rate, usualGap, quiet, last, sinceLast } =
    statistics;
  const change = previous === null ? 0 : count - previous;
  const waiting = waitingForRelease(repositories);

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Metric>
        <MetricLabel>
          <TagIcon aria-hidden />
          Releases made
        </MetricLabel>
        <MetricValue>{count}</MetricValue>
        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
          {change !== 0 ? (
            // More Releases is not in itself better, so the change takes no side.
            <MetricChange trend={change > 0 ? "up" : "down"} tone="neutral">
              {Math.abs(change)} {change > 0 ? "more" : "fewer"}
            </MetricChange>
          ) : null}
          <MetricPeriod>
            {previous === null
              ? `in ${period.said}`
              : change === 0
                ? `in ${period.said}, the same as in ${period.before}`
                : `than in ${period.before}`}
          </MetricPeriod>
        </div>
      </Metric>

      <Metric>
        <MetricLabel>
          <RepeatIcon aria-hidden />
          Usual gap
        </MetricLabel>
        <MetricValue>
          {usualGap === null ? "None" : sayDays(usualGap)}
        </MetricValue>
        <MetricPeriod>
          {usualGap === null
            ? "It takes two days with a Release to have a gap"
            : `from one day with a Release to the next${rate ? `, about ${sayRate(rate.value)} a ${rate.per}` : ""}`}
        </MetricPeriod>
      </Metric>

      <Metric>
        <MetricLabel>
          <HistoryIcon aria-hidden />
          Since the last Release
        </MetricLabel>
        <MetricValue>
          {sinceLast === null
            ? "None"
            : sinceLast === 0
              ? "Today"
              : plural(sinceLast, "day")}
        </MetricValue>
        <MetricPeriod>
          {last === null
            ? "No Release yet"
            : `${last.release.tag} of ${last.repository}, ${sayDayYear(last.day)}${
                quiet && quiet.to === null && quiet.days > 0
                  ? `; the longest wait in ${period.said}`
                  : ""
              }`}
        </MetricPeriod>
      </Metric>

      <Metric>
        <MetricLabel>
          <GitCommitHorizontalIcon aria-hidden />
          Not yet in a Release
        </MetricLabel>
        <MetricValue>
          {waiting.measured === 0 ? "None" : waiting.commits}
        </MetricValue>
        <MetricPeriod>
          {waiting.measured === 0
            ? "No Repository could be measured"
            : waiting.commits === 0
              ? "Every commit on a production branch is in a Release"
              : `${waiting.commits === 1 ? "commit" : "commits"} in ${
                  waiting.repositories.length === 1
                    ? waiting.repositories[0]
                    : plural(
                        waiting.repositories.length,
                        "Repository",
                        "Repositories"
                      )
                }${waiting.oldestAt ? `, the oldest for ${waitedFor(waiting.oldestAt)}` : ""}`}
        </MetricPeriod>
      </Metric>
    </div>
  );
}
