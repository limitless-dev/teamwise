import { cn } from "@teamwise/ui";

import type { Cut } from "./workload-helpers";

/**
 * One way of taking a load apart: each slice with its count and a bar that
 * is its share of the largest slice. A slice that needs the lead (overdue,
 * old) can be given a tone.
 */
export function Breakdown({
  title,
  cuts,
  tones = {},
  className,
}: {
  title: string;
  cuts: Array<Cut>;
  /** Slices drawn in a warning tone, by label. */
  tones?: Record<string, "warning">;
  className?: string;
}) {
  if (cuts.length === 0) return null;
  const most = Math.max(...cuts.map((slice) => slice.count));
  return (
    <section className={cn("min-w-0 space-y-1.5", className)}>
      <h4 className="text-muted-foreground text-xs font-medium">{title}</h4>
      <ul className="space-y-1">
        {cuts.map(({ label, count }) => (
          <li
            key={label}
            className="grid grid-cols-[minmax(0,1fr)_1.5rem_4rem] items-center gap-2 text-sm"
          >
            <span
              title={label}
              className={cn(
                "truncate",
                tones[label] === "warning" && "text-warning font-medium"
              )}
            >
              {label}
            </span>
            <span className="text-end font-medium tabular-nums">{count}</span>
            <span aria-hidden className="bg-chart-grid h-1.5">
              <span
                className={cn(
                  "block h-full",
                  tones[label] === "warning"
                    ? "bg-warning-solid"
                    : "bg-chart-brand-2"
                )}
                style={{ width: `${(count / most) * 100}%` }}
              />
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
