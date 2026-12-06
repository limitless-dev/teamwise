import { useId, useState } from "react";

import { cn } from "@teamwise/ui";

import { formatDate, plural } from "@/lib/format";

import { trendPoints } from "./test-helpers";

const WIDTH = 160;
const HEIGHT = 44;
const INSET = 8;

/**
 * One figure over the recent pipelines as a small line, oldest first, with
 * the newest marked. Pointing at a reading names its date and figure
 * underneath; at rest the line says nothing. Drawn only when there are at least two readings.
 */
export function TrendLine({
  points,
  measure,
  format,
  rising = "neutral",
}: {
  points: Array<{ at: string; value: number }>;
  /** What is measured, for the description: "Coverage". */
  measure: string;
  format: (value: number) => string;
  /**
   * What a rise means. "good" draws a rise in the success colour and a fall
   * in the error colour, as DGA's trend does. "neutral" takes no side:
   * more tests or a longer run is not in itself good or bad.
   */
  rising?: "good" | "neutral";
}) {
  const [hovered, setHovered] = useState<number | null>(null);
  const gradient = useId();
  const placed = trendPoints(points, WIDTH, HEIGHT, INSET);
  const first = placed[0];
  const last = placed.at(-1);
  if (!first || !last || placed.length < 2) return null;

  const path = placed
    .map((point, index) => `${index === 0 ? "M" : "L"}${point.x},${point.y}`)
    .join(" ");
  const area = `${path} L${last.x},${HEIGHT} L${first.x},${HEIGHT} Z`;
  const column = (WIDTH - INSET * 2) / (placed.length - 1);
  const marked = hovered === null ? last : (placed[hovered] ?? last);

  return (
    <div className="space-y-1">
      <svg
        role="img"
        aria-label={`${measure} over ${plural(placed.length, "pipeline")}: from ${format(first.value)} on ${formatDate(first.at)} to ${format(last.value)} on ${formatDate(last.at)}`}
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        width={WIDTH}
        height={HEIGHT}
        className={cn(
          "max-w-full overflow-visible",
          rising === "neutral"
            ? "text-info"
            : last.value < first.value
              ? "text-destructive"
              : "text-success"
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
      {/* Holds its line while empty, so pointing at a reading moves nothing. */}
      <p className="text-muted-foreground min-h-4 text-xs tabular-nums">
        {hovered === null
          ? null
          : `${formatDate(marked.at)}: ${format(marked.value)}`}
      </p>
    </div>
  );
}
