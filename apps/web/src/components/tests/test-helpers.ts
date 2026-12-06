import type { TestStatus, TestsView } from "@teamwise/contracts";

export const STATUS_LABEL: Record<TestStatus, string> = {
  failed: "Failed",
  passed: "Passed",
  skipped: "Skipped",
};

/** Worst first: the order outcomes are always listed in. */
export const STATUSES: Array<TestStatus> = ["failed", "passed", "skipped"];

const whole = (value: number) => Math.round(value);

/**
 * A length of time from seconds, at the precision worth reading: "84 ms",
 * "12.4 s", "3 min 20 s", "1 h 5 min".
 */
export function formatTime(seconds: number): string {
  if (seconds < 0.0005) return "0 ms";
  if (seconds < 1) return `${whole(seconds * 1000)} ms`;
  if (seconds < 60) return `${Math.round(seconds * 10) / 10} s`;
  const total = whole(seconds);
  if (total < 3600) {
    const rest = total % 60;
    return `${Math.floor(total / 60)} min${rest > 0 ? ` ${rest} s` : ""}`;
  }
  const minutes = Math.floor((total % 3600) / 60);
  return `${Math.floor(total / 3600)} h${minutes > 0 ? ` ${minutes} min` : ""}`;
}

/** 1234 → "1,234". */
export const formatCount = (count: number) => count.toLocaleString("en");

type Named = { name: string; value: number };

/** The figures for the tiles that sum up every Repository. */
export function summarise(view: TestsView) {
  const repositories = view.projects.flatMap((project) => project.repositories);
  let tests = 0;
  let failed = 0;
  let skipped = 0;
  let testSeconds = 0;
  let reporting = 0;
  let longest: Named | null = null;
  let lowest: Named | null = null;
  const failing: Array<string> = [];

  for (const repository of repositories) {
    const tally = repository.tests?.tally;
    if (tally) {
      reporting += 1;
      tests += tally.total;
      failed += tally.failed;
      skipped += tally.skipped;
      if (tally.failed > 0) failing.push(repository.name);
      const seconds = repository.tests?.testSeconds ?? null;
      if (seconds !== null) {
        testSeconds += seconds;
        if (longest === null || seconds > longest.value) {
          longest = { name: repository.name, value: seconds };
        }
      }
    }
    const coverage = repository.coverage?.latest ?? null;
    if (coverage !== null && (lowest === null || coverage < lowest.value)) {
      lowest = { name: repository.name, value: coverage };
    }
  }
  return {
    repositories: repositories.length,
    /** How many Repositories publish a test report. */
    reporting,
    tests,
    failed,
    skipped,
    failing,
    testSeconds,
    longest,
    lowest,
  };
}

export type TrendPoint = { x: number; y: number; at: string; value: number };

/**
 * Where each reading sits in a box of the given size. The scale runs from
 * the lowest to the highest reading, since a trend line shows shape, not level.
 */
export function trendPoints(
  points: Array<{ at: string; value: number }>,
  width: number,
  height: number,
  inset: number
): Array<TrendPoint> {
  const values = points.map((point) => point.value);
  const low = Math.min(...values);
  const span = Math.max(...values) - low;
  const step =
    points.length > 1 ? (width - inset * 2) / (points.length - 1) : 0;
  return points.map((point, index) => ({
    ...point,
    x: inset + index * step,
    y:
      span === 0
        ? height / 2
        : height - inset - ((point.value - low) / span) * (height - inset * 2),
  }));
}
