import { cn } from "@teamwise/ui";

import { MAX_TICKS } from "./gap-summary";

const TICK = 3;
const STEP = 5;
const HEIGHT = 12;
const WIDTH = MAX_TICKS * STEP + 14;

/**
 * One mark per commit, so a Gap's size can be compared down a column. Past
 * the last mark it trails off rather than pretend to a scale; the exact
 * number is always written next to it.
 */
export function GapTicks({
  count,
  className,
}: {
  count: number;
  className?: string;
}) {
  const shown = Math.min(count, MAX_TICKS);
  return (
    <svg
      aria-hidden
      width={WIDTH}
      height={HEIGHT}
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      className={cn("shrink-0", className)}
    >
      <line
        x1={0}
        x2={WIDTH}
        y1={HEIGHT - 0.5}
        y2={HEIGHT - 0.5}
        className="stroke-border"
      />
      {Array.from({ length: shown }, (_, index) => (
        <rect
          key={index}
          x={index * STEP}
          y={0}
          width={TICK}
          height={HEIGHT - 1}
          rx={1}
          className="fill-current"
        />
      ))}
      {count > MAX_TICKS
        ? [0, 1, 2].map((dot) => (
            <circle
              key={dot}
              cx={MAX_TICKS * STEP + 2 + dot * 4.5}
              cy={HEIGHT - 3.5}
              r={1.25}
              className="fill-current"
              opacity={0.8 - dot * 0.25}
            />
          ))
        : null}
    </svg>
  );
}
