import type { Tally } from "@teamwise/contracts";
import { cn } from "@teamwise/ui";

import { formatPoints, tallyTotal } from "./sprint-helpers";

type Part = keyof Tally;

const PARTS: Record<Part, { label: string; className: string }> = {
  done: { label: "done", className: "bg-success-solid" },
  inProgress: { label: "in progress", className: "bg-info-solid" },
  todo: { label: "to do", className: "bg-muted-foreground/40" },
};

/** Progress reads from what is finished; load reads from what is still open. */
const ORDER: Record<"progress" | "load", Array<Part>> = {
  progress: ["done", "inProgress", "todo"],
  load: ["todo", "inProgress", "done"],
};

function describe(tally: Tally, order: Array<Part>): string {
  return order
    .map((part) => `${formatPoints(tally[part])} ${PARTS[part].label}`)
    .join(", ");
}

/**
 * One whole split into to do, in progress and done. With `of`, the bar's
 * length is its share of that number, so bars in a column can be compared.
 */
export function TallyBar({
  tally,
  order = "progress",
  of,
  className,
}: {
  tally: Tally;
  order?: "progress" | "load";
  /** The total the full width stands for. Omitted: this tally's own total. */
  of?: number;
  className?: string;
}) {
  const total = tallyTotal(tally);
  const parts = ORDER[order].filter((part) => tally[part] > 0);
  const share = of && of > 0 ? total / of : 1;

  return (
    <div
      role="img"
      aria-label={describe(tally, ORDER[order])}
      className={cn("flex h-2 w-full", className)}
    >
      {total === 0 ? (
        <div className="bg-muted h-full w-full rounded-full" />
      ) : (
        <div
          className="flex h-full min-w-2 gap-0.5"
          style={{ width: `${share * 100}%` }}
        >
          {parts.map((part) => (
            <div
              key={part}
              className={cn(
                "h-full min-w-1 rounded-full",
                PARTS[part].className
              )}
              style={{ flexGrow: tally[part], flexBasis: 0 }}
            />
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * What the colours of a TallyBar stand for. With a tally it also gives the
 * number behind each part.
 */
export function TallyLegend({
  tally,
  order = "progress",
  className,
}: {
  tally?: Tally;
  order?: "progress" | "load";
  className?: string;
}) {
  return (
    <ul
      className={cn(
        "text-muted-foreground flex flex-wrap gap-x-3 gap-y-0.5 text-xs",
        className
      )}
    >
      {ORDER[order].map((part) => (
        <li key={part} className="inline-flex items-center gap-1.5">
          <span
            aria-hidden
            className={cn("size-2 rounded-full", PARTS[part].className)}
          />
          {tally ? (
            <span>
              <span className="text-foreground font-medium tabular-nums">
                {formatPoints(tally[part])}
              </span>{" "}
              {PARTS[part].label}
            </span>
          ) : (
            <span className="first-letter:uppercase">{PARTS[part].label}</span>
          )}
        </li>
      ))}
    </ul>
  );
}
