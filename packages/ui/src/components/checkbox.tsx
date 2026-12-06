"use client";

import { Checkbox as CheckboxPrimitive } from "@base-ui/react/checkbox";
import { CheckIcon, MinusIcon } from "lucide-react";

import { cn } from "@teamwise/ui/lib/utils";

// The fill once checked. DGA's checkbox is the brand green; its Neutral
// style, used in filter lists, is black.
const CHECKED = {
  primary:
    "data-checked:border-primary data-checked:bg-primary hover:data-checked:border-primary-hover hover:data-checked:bg-primary-hover data-indeterminate:border-primary data-indeterminate:bg-primary text-primary-foreground",
  neutral:
    "data-checked:border-neutral-solid data-checked:bg-neutral-solid hover:data-checked:border-neutral-solid-hover hover:data-checked:bg-neutral-solid-hover data-indeterminate:border-neutral-solid data-indeterminate:bg-neutral-solid text-neutral-solid-foreground",
};

function Checkbox({
  className,
  variant = "primary",
  size = "default",
  ...props
}: CheckboxPrimitive.Root.Props & {
  variant?: keyof typeof CHECKED;
  /** `sm` is DGA's x-small, 16px; the default is its medium, 20px. */
  size?: "sm" | "default";
}) {
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      data-size={size}
      // Local patch (4898f839): data-indeterminate styles + MinusIcon so the
      // checkbox renders Base UI's indeterminate state (admin bulk-select).
      // DGA checkbox: 2px radius, control border, filled once checked.
      className={cn(
        "peer group border-muted-foreground hover:border-foreground aria-invalid:border-destructive disabled:border-disabled-foreground disabled:bg-disabled disabled:text-disabled-foreground focus-visible:focus-ring relative flex shrink-0 items-center justify-center rounded-xs border bg-transparent transition-colors outline-none group-has-[:focus-visible]/field-label:outline-none after:absolute after:-inset-x-3 after:-inset-y-2 disabled:cursor-not-allowed data-[size=default]:size-5 data-[size=sm]:size-4",
        CHECKED[variant],
        className
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator
        data-slot="checkbox-indicator"
        className="grid place-content-center text-current transition-none group-data-[size=default]:[&>svg]:size-4 group-data-[size=sm]:[&>svg]:size-3"
      >
        <CheckIcon className="group-data-indeterminate:hidden" />
        <MinusIcon className="hidden group-data-indeterminate:block" />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
}

export { Checkbox };
