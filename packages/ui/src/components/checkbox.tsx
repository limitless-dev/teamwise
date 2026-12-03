"use client";

import { Checkbox as CheckboxPrimitive } from "@base-ui/react/checkbox";
import { CheckIcon, MinusIcon } from "lucide-react";

import { cn } from "@teamwise/ui/lib/utils";

function Checkbox({ className, ...props }: CheckboxPrimitive.Root.Props) {
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      // Local patch (4898f839): data-indeterminate styles + MinusIcon so the
      // checkbox renders Base UI's indeterminate state (admin bulk-select).
      // DGA checkbox, medium: 20 square, 2px radius, control border; checked
      // is the brand fill.
      className={cn(
        "peer group border-muted-foreground text-primary-foreground hover:border-foreground data-checked:border-primary data-checked:bg-primary hover:data-checked:border-primary-hover hover:data-checked:bg-primary-hover data-indeterminate:border-primary data-indeterminate:bg-primary aria-invalid:border-destructive disabled:border-disabled-foreground disabled:bg-disabled disabled:text-disabled-foreground focus-visible:focus-ring relative flex size-5 shrink-0 items-center justify-center rounded-xs border bg-transparent transition-colors outline-none group-has-[:focus-visible]/field-label:outline-none after:absolute after:-inset-x-3 after:-inset-y-2 disabled:cursor-not-allowed",
        className
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator
        data-slot="checkbox-indicator"
        className="grid place-content-center text-current transition-none [&>svg]:size-4"
      >
        <CheckIcon className="group-data-indeterminate:hidden" />
        <MinusIcon className="hidden group-data-indeterminate:block" />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
}

export { Checkbox };
