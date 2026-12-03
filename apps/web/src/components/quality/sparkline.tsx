import { useId, useState } from "react";

import { cn } from "@teamwise/ui";

import { formatDate, formatPercent, plural } from "@/lib/format";

import { sparklinePoints } from "./quality-helpers";

const WIDTH = 160;
const HEIGHT = 48;
const INSET = 8;

/**
 * Coverage readings as a small line, oldest first, with the newest marked.
 * Pointing at a reading names its date and figure underneath.
 */
export function CoverageSparkline({
  points,
}: {
  points: Array<{ at: string; value: number }>;
}) {
  const [hovered, setHovered] = useState<number | null>(null);
  const gradient = useId();
  const placed = sparklinePoints(points, WIDTH, HEIGHT, INSET);
  const first = placed[0];
  const last = placed.at(-1);
  if (!first || !last || placed.length < 2) return null;

  const path = placed
    .map((point, index) => `${index === 0 ? "M" : "L"}${point.x},${point.y}`)
    .join(" ");
  const area = `${path} L${last.x},${HEIGHT} L${first.x},${HEIGHT} Z`;
  // Falling coverage is drawn in the error colour, as DGA's negative trend is.
  const falling = last.value < first.value;
  const column = (WIDTH - INSET * 2) / (placed.length - 1);
  const marked = hovered === null ? last : (placed[hovered] ?? last);

  return (
    <div className="space-y-1">
      <svg
        role="img"
        aria-label={`Coverage over ${plural(placed.length, "reading")}: from ${formatPercent(first.value)} on ${formatDate(first.at)} to ${formatPercent(last.value)} on ${formatDate(last.at)}`}
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        width={WIDTH}
        height={HEIGHT}
        className={cn(
          "max-w-full overflow-visible",
          falling ? "text-destructive" : "text-success"
        )}
        onMouseLeave={() => {
          setHovered(null);
        }}
      >
        <defs>
          <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="currentColor" stopOpacity={0.2} />
            <stop offset="100%" stopColor="currentColor" stopOpacity={0} />
          </linearGradient>
        </defs>
        {/* DGA's trend line: the area under it fades out, the line is 2px. */}
        <path d={area} fill={`url(#${gradient})`} stroke="none" />
        <path
          d={path}
          fill="none"
          stroke="currentColor"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle
          cx={marked.x}
          cy={marked.y}
          r={7}
          fill="none"
          stroke="currentColor"
          strokeOpacity={0.2}
          strokeWidth={2}
        />
        <circle
          cx={marked.x}
          cy={marked.y}
          r={3.5}
          stroke="currentColor"
          strokeWidth={2}
          className="fill-card"
        />
        {placed.map((point, index) => (
          <rect
            key={point.at}
            x={point.x - column / 2}
            y={0}
            width={column}
            height={HEIGHT}
            fill="transparent"
            onMouseEnter={() => {
              setHovered(index);
            }}
          />
        ))}
      </svg>
      <p className="text-muted-foreground text-xs tabular-nums">
        {hovered === null
          ? `Last ${plural(placed.length, "reading")}, since ${formatDate(first.at)}`
          : `${formatDate(marked.at)}: ${formatPercent(marked.value)}`}
      </p>
    </div>
  );
}
