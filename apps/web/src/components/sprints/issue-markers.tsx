import { BanIcon, TimerOffIcon, UserRoundXIcon } from "lucide-react";

import {
  Badge,
  cn,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@teamwise/ui";

/** Flagged as an impediment in Jira, or in a status named "blocked". */
export function BlockedMarker() {
  return (
    <Badge variant="destructive">
      <BanIcon aria-hidden />
      Blocked
    </Badge>
  );
}

/** In progress with no status change for longer than the threshold. */
export function StalledMarker({ detail }: { detail?: string | null }) {
  const badge = (
    <Badge variant="warning">
      <TimerOffIcon aria-hidden />
      Stalled
    </Badge>
  );
  if (!detail) return badge;
  return (
    <Tooltip>
      <TooltipTrigger render={<span className="inline-flex" />}>
        {badge}
      </TooltipTrigger>
      <TooltipContent>{detail}</TooltipContent>
    </Tooltip>
  );
}

/**
 * Said out loud, so an issue nobody owns does not pass as a blank cell.
 * When Jira does name someone, a Placeholder, the hint says who.
 */
export function UnassignedMarker({
  placeholder,
  className,
}: {
  /** The name of the Placeholder Jira assigns the issue to. */
  placeholder?: string | null;
  className?: string;
}) {
  const marker = (
    <span
      className={cn("text-warning inline-flex items-center gap-1", className)}
    >
      <UserRoundXIcon aria-hidden className="size-3.5 shrink-0" />
      Unassigned
    </span>
  );
  if (!placeholder) return marker;
  return (
    <Tooltip>
      <TooltipTrigger render={<span className="inline-flex" />}>
        {marker}
      </TooltipTrigger>
      <TooltipContent>
        Jira names {placeholder}, a Placeholder: nobody has taken it yet
      </TooltipContent>
    </Tooltip>
  );
}

/** A count of issues in trouble, quiet when there are none. */
export function TroubleCount({
  count,
  label,
  tone,
  icon: Icon,
}: {
  count: number;
  label: string;
  tone: "red" | "amber";
  icon: typeof BanIcon;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 text-sm",
        count === 0
          ? "text-muted-foreground"
          : tone === "red"
            ? "text-destructive"
            : "text-warning"
      )}
    >
      <Icon aria-hidden className="size-4 shrink-0" />
      <span>
        <span className="font-medium tabular-nums">{count}</span> {label}
      </span>
    </span>
  );
}
