import type { QualityView } from "@teamwise/contracts";

import { formatPercent, plural } from "@/lib/format";

import { summarise } from "./quality-helpers";

/** One sentence for every Repository together: the worst of both measures. */
export function QualitySummary({ view }: { view: QualityView }) {
  const summary = summarise(view);
  // Say so when the count leaves out Repositories that gave no reading.
  const across =
    summary.scanned < summary.repositories
      ? `in the ${summary.scanned} of ${plural(summary.repositories, "Repository", "Repositories")} read so far`
      : `across ${plural(summary.repositories, "Repository", "Repositories")}`;
  const worst = summary.critical + summary.high;

  return (
    <p className="max-w-prose text-sm text-pretty">
      {summary.scanned === 0 ? (
        <>Vulnerabilities have not been read for any Repository yet.</>
      ) : worst === 0 ? (
        <>No critical or high vulnerabilities are open {across}.</>
      ) : (
        <>
          <span className="text-destructive font-semibold tabular-nums">
            {summary.critical} critical
          </span>{" "}
          and{" "}
          <span className="text-warning font-semibold tabular-nums">
            {summary.high} high
          </span>{" "}
          {worst === 1 ? "vulnerability is" : "vulnerabilities are"} open{" "}
          {across}.
        </>
      )}{" "}
      {summary.lowest ? (
        <>
          The lowest coverage is{" "}
          <span className="font-semibold tabular-nums">
            {formatPercent(summary.lowest.value)}
          </span>
          , in {summary.lowest.name}.
        </>
      ) : (
        <>No Repository has reported coverage.</>
      )}
    </p>
  );
}
