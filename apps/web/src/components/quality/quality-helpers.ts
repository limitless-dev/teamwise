import type {
  QualityView,
  Severity,
  SeverityCounts,
  Vulnerability,
  VulnerabilityState,
} from "@teamwise/contracts";

/** Worst first: the order severities are always listed in. */
export const SEVERITIES: Array<Severity> = [
  "critical",
  "high",
  "medium",
  "low",
  "other",
];

export const SEVERITY_LABEL: Record<Severity, string> = {
  critical: "Critical",
  high: "High",
  medium: "Medium",
  low: "Low",
  other: "Other",
};

export const STATE_LABEL: Record<VulnerabilityState, string> = {
  open: "Open",
  resolved: "Resolved",
  dismissed: "Dismissed",
};

/** Which vulnerabilities the lists show. */
export type VulnerabilityFilter = "open" | "all";

export const countAll = (counts: SeverityCounts) =>
  SEVERITIES.reduce((sum, severity) => sum + counts[severity], 0);

const STATE_ORDER: Array<VulnerabilityState> = [
  "open",
  "resolved",
  "dismissed",
];

/** Open ones first, and within a state the worst first. */
export function sortVulnerabilities(
  vulnerabilities: Array<Vulnerability>
): Array<Vulnerability> {
  return [...vulnerabilities].sort(
    (a, b) =>
      STATE_ORDER.indexOf(a.state) - STATE_ORDER.indexOf(b.state) ||
      SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity) ||
      a.title.localeCompare(b.title)
  );
}

/** The figures for the one sentence that sums up every Repository. */
export function summarise(view: QualityView) {
  const repositories = view.projects.flatMap((project) => project.repositories);
  let critical = 0;
  let high = 0;
  let lowest: { name: string; value: number } | null = null;
  for (const repository of repositories) {
    critical += repository.vulnerabilities?.open.critical ?? 0;
    high += repository.vulnerabilities?.open.high ?? 0;
    const value = repository.coverage?.latest ?? null;
    if (value !== null && (lowest === null || value < lowest.value)) {
      lowest = { name: repository.name, value };
    }
  }
  return {
    repositories: repositories.length,
    critical,
    high,
    lowest,
    /** How many Repositories had a vulnerability reading at all. */
    scanned: repositories.filter(
      (repository) =>
        repository.vulnerabilities !== null &&
        repository.vulnerabilities.problem === null
    ).length,
  };
}

export type SparklinePoint = {
  x: number;
  y: number;
  at: string;
  value: number;
};

/**
 * Where each reading sits in a box of the given size. The scale runs from
 * the lowest to the highest reading, since a sparkline shows shape, not level.
 */
export function sparklinePoints(
  points: Array<{ at: string; value: number }>,
  width: number,
  height: number,
  inset: number
): Array<SparklinePoint> {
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
