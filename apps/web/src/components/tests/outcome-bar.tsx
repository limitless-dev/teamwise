import type { TestStatus, TestTally } from "@teamwise/contracts";
import { cn } from "@teamwise/ui";

import { formatCount, STATUS_LABEL, STATUSES } from "./test-helpers";

const FILL: Record<TestStatus, string> = {
  failed: "bg-destructive-solid",
  passed: "bg-success-solid",
  skipped: "bg-muted-foreground/40",
};

/**
 * How the tests of one run ended, as one bar split into failed, passed and
 * skipped, with the number behind each part written out beneath it.
 */
export function OutcomeBar({
  tally,
  className,
}: {
  tally: TestTally;
  className?: string;
}) {
  const present = STATUSES.filter((status) => tally[status] > 0);
  return (
    <div className={cn("space-y-1.5", className)}>
      <div
        role="img"
        aria-label={STATUSES.map(
          (status) =>
            `${formatCount(tally[status])} ${STATUS_LABEL[status].toLowerCase()}`
        ).join(", ")}
        className="flex h-2 w-full gap-0.5"
      >
        {present.map((status) => (
          <div
            key={status}
            // A handful of failures among hundreds must still be seen.
            className={cn("h-full min-w-1.5 rounded-full", FILL[status])}
            style={{ flexGrow: tally[status], flexBasis: 0 }}
          />
        ))}
      </div>
      <ul className="text-muted-foreground flex flex-wrap gap-x-3 gap-y-0.5 text-xs">
        {STATUSES.map((status) => (
          <li key={status} className="inline-flex items-center gap-1.5">
            <span
              aria-hidden
              className={cn("size-2 rounded-full", FILL[status])}
            />
            <span>
              <span
                className={cn(
                  "font-medium tabular-nums",
                  status === "failed" && tally.failed > 0
                    ? "text-destructive"
                    : "text-foreground"
                )}
              >
                {formatCount(tally[status])}
              </span>{" "}
              {STATUS_LABEL[status].toLowerCase()}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
