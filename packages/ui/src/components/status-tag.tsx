import type * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@teamwise/ui/lib/utils";

// DGA status tag: a pill with a dot before the label. "subtle" tints the
// pill, "ghost" is the dot and label alone, "inverted" fills the pill.
const statusTagVariants = cva(
  "group/status-tag inline-flex w-fit shrink-0 items-center rounded-full font-medium whitespace-nowrap",
  {
    variants: {
      variant: {
        subtle: "",
        ghost: "text-tag-foreground bg-transparent px-0!",
        inverted: "text-primary-foreground",
      },
      tone: {
        neutral: "",
        info: "",
        success: "",
        warning: "",
        destructive: "",
      },
      size: {
        sm: "text-2xs h-5 gap-2 px-2",
        default: "h-6 gap-2 px-2 text-sm",
        lg: "h-8 gap-2 px-4 text-base",
      },
    },
    compoundVariants: [
      {
        variant: "subtle",
        tone: "neutral",
        className: "bg-tag text-tag-foreground",
      },
      {
        variant: "subtle",
        tone: "info",
        className: "bg-info-subtle text-info-strong",
      },
      {
        variant: "subtle",
        tone: "success",
        className: "bg-success-subtle text-success-strong",
      },
      {
        variant: "subtle",
        tone: "warning",
        className: "bg-warning-subtle text-warning-strong",
      },
      {
        variant: "subtle",
        tone: "destructive",
        className: "bg-destructive-subtle text-destructive-strong",
      },
      {
        variant: "inverted",
        tone: "neutral",
        className: "bg-neutral-inverted",
      },
      { variant: "inverted", tone: "info", className: "bg-info-inverted" },
      {
        variant: "inverted",
        tone: "success",
        className: "bg-success-inverted",
      },
      {
        variant: "inverted",
        tone: "warning",
        className: "bg-warning-inverted",
      },
      {
        variant: "inverted",
        tone: "destructive",
        className: "bg-destructive-inverted",
      },
    ],
    defaultVariants: {
      variant: "subtle",
      tone: "neutral",
      size: "default",
    },
  }
);

/** The dot takes the status colour; on an inverted pill it is white at 60%. */
const DOT: Record<NonNullable<StatusTagProps["tone"]>, string> = {
  neutral: "bg-tag-outline",
  info: "bg-info-strong",
  success: "bg-success-strong",
  warning: "bg-warning-strong",
  destructive: "bg-destructive-strong",
};

type StatusTagProps = React.ComponentProps<"span"> &
  VariantProps<typeof statusTagVariants>;

function StatusTag({
  className,
  variant = "subtle",
  tone = "neutral",
  size = "default",
  children,
  ...props
}: StatusTagProps) {
  return (
    <span
      data-slot="status-tag"
      data-variant={variant}
      data-tone={tone}
      className={cn(statusTagVariants({ variant, tone, size }), className)}
      {...props}
    >
      <span
        aria-hidden
        data-slot="status-tag-dot"
        className={cn(
          "size-2.5 shrink-0 rounded-full",
          variant === "inverted"
            ? "bg-primary-foreground/60"
            : DOT[tone ?? "neutral"]
        )}
      />
      {children}
    </span>
  );
}

export { StatusTag, statusTagVariants };
export type { StatusTagProps };
