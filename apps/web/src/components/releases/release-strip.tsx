import { RECENT_DAYS, WINDOW_DAYS } from "./release-counts";

const HEIGHT = 30;
const BASE = HEIGHT - 2;
const RADIUS = 2.5;

/** Where a moment so many days ago falls along the strip. */
const across = (daysAgo: number) =>
  `${((WINDOW_DAYS - daysAgo) / WINDOW_DAYS) * 100}%`;

/**
 * The last 90 days with one dot per Release on the day it was made; Releases
 * made on the same day stack. It shows when, the numbers above it say how
 * many.
 */
export function ReleaseStrip({ daysAgo }: { daysAgo: Array<number> }) {
  const byDay = new Map<number, number>();
  for (const days of daysAgo) {
    const day = Math.floor(days);
    byDay.set(day, (byDay.get(day) ?? 0) + 1);
  }
  const tallest = Math.max(1, ...byDay.values());
  // Stacks shrink their spacing rather than run off the top.
  const step = Math.min(7, (BASE - 2 * RADIUS - 1) / Math.max(1, tallest - 1));

  return (
    <div aria-hidden>
      <svg width="100%" height={HEIGHT} className="block overflow-visible">
        <rect
          x={across(RECENT_DAYS)}
          y={0}
          width={`${(RECENT_DAYS / WINDOW_DAYS) * 100}%`}
          height={BASE}
          className="fill-muted"
        />
        <line
          x1={0}
          x2="100%"
          y1={BASE + 0.5}
          y2={BASE + 0.5}
          className="stroke-border"
        />
        {[...byDay].flatMap(([day, count]) =>
          Array.from({ length: count }, (_, index) => (
            <circle
              key={`${day}-${index}`}
              cx={across(day + 0.5)}
              cy={BASE - RADIUS - 1.5 - index * step}
              r={RADIUS}
              className="fill-foreground/70"
            />
          ))
        )}
      </svg>
      <div className="text-muted-foreground relative mt-1 h-4 text-[0.6875rem] leading-4">
        <span className="absolute start-0">{WINDOW_DAYS} days ago</span>
        <span
          className="absolute -translate-x-1/2"
          style={{ left: across(RECENT_DAYS) }}
        >
          {RECENT_DAYS} days ago
        </span>
        <span className="absolute end-0">today</span>
      </div>
    </div>
  );
}
