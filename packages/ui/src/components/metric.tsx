import type * as React from "react";
import { ArrowDownIcon, ArrowUpIcon } from "lucide-react";

import { cn } from "@teamwise/ui/lib/utils";

/**
 * DGA metric: a label, one large figure, and how it changed. "card" is the
 * figure on its own panel; "plain" is for a figure inside another card.
 */
function Metric({
  className,
  variant = "card",
  ...props
}: React.ComponentProps<"div"> & { variant?: "card" | "plain" }) {
  return (
    <div
      data-slot="metric"
      data-variant={variant}
      className={cn(
        "flex min-w-0 flex-col gap-3",
        variant === "card" &&
          "bg-card text-card-foreground rounded-lg p-4 shadow-md",
        className
      )}
      {...props}
    />
  );
}

function MetricLabel({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="metric-label"
      className={cn(
        "text-paragraph flex items-center gap-2 text-sm font-medium [&_svg:not([class*='size-'])]:size-5",
        className
      )}
      {...props}
    />
  );
}

function MetricValue({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="metric-value"
      className={cn("text-heading text-4xl font-bold tabular-nums", className)}
      {...props}
    />
  );
}

/** How the figure moved. Up reads as good and down as bad unless told so. */
function MetricChange({
  className,
  trend,
  tone = trend === "up" ? "success" : "destructive",
  children,
  ...props
}: React.ComponentProps<"span"> & {
  trend: "up" | "down";
  tone?: "success" | "destructive" | "neutral";
}) {
  const Icon = trend === "up" ? ArrowUpIcon : ArrowDownIcon;
  return (
    <span
      data-slot="metric-change"
      data-trend={trend}
      className={cn(
        "inline-flex items-center gap-0.5 text-sm font-medium whitespace-nowrap",
        tone === "success" && "text-success",
        tone === "destructive" && "text-destructive",
        tone === "neutral" && "text-paragraph",
        className
      )}
      {...props}
    >
      <Icon aria-hidden className="size-6 shrink-0" />
      {children}
    </span>
  );
}

function MetricPeriod({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="metric-period"
      className={cn("text-muted-foreground text-sm", className)}
      {...props}
    />
  );
}

export { Metric, MetricLabel, MetricValue, MetricChange, MetricPeriod };
