import type {
  Severity,
  SeverityCounts,
  VulnerabilityState,
} from "@teamwise/contracts";
import { Badge, cn, StatusTag } from "@teamwise/ui";

import {
  SEVERITIES,
  SEVERITY_LABEL,
  STATE_LABEL,
} from "./vulnerability-helpers";

const TONE: Record<Severity, "destructive" | "warning" | "secondary"> = {
  critical: "destructive",
  high: "warning",
  medium: "secondary",
  low: "secondary",
  other: "secondary",
};

/** The quieter severities are told apart by how strong their text is. */
const MUTED: Partial<Record<Severity, true>> = { low: true, other: true };

/** A severity by name, with critical and high made to stand out. */
export function SeverityBadge({
  severity,
  count,
  quiet = false,
}: {
  severity: Severity;
  /** With a count it reads "2 critical"; without, "Critical". */
  count?: number;
  /** For a vulnerability that is no longer open: named, not alarming. */
  quiet?: boolean;
}) {
  return (
    <Badge
      variant={quiet ? "secondary" : TONE[severity]}
      className={cn(
        "tabular-nums",
        (quiet || MUTED[severity]) && "text-muted-foreground"
      )}
    >
      {count === undefined
        ? SEVERITY_LABEL[severity]
        : `${count} ${SEVERITY_LABEL[severity].toLowerCase()}`}
    </Badge>
  );
}

/** Open counts by severity, worst first, leaving out the ones at zero. */
export function OpenSeverities({ counts }: { counts: SeverityCounts }) {
  const present = SEVERITIES.filter((severity) => counts[severity] > 0);
  if (present.length === 0) return null;
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {present.map((severity) => (
        <SeverityBadge
          key={severity}
          severity={severity}
          count={counts[severity]}
        />
      ))}
    </span>
  );
}

const STATE_TONE: Record<
  VulnerabilityState,
  "warning" | "success" | "neutral"
> = {
  open: "warning",
  resolved: "success",
  dismissed: "neutral",
};

/** Whether a vulnerability is still to deal with. */
export function VulnerabilityStateLabel({
  state,
}: {
  state: VulnerabilityState;
}) {
  return (
    <StatusTag variant="ghost" tone={STATE_TONE[state]}>
      {STATE_LABEL[state]}
    </StatusTag>
  );
}
