"use client";

import { Separator as SeparatorPrimitive } from "@base-ui/react/separator";

import { cn } from "@teamwise/ui/lib/utils";

function Separator({
  className,
  orientation = "horizontal",
  ...props
}: SeparatorPrimitive.Props) {
  return (
    <SeparatorPrimitive
      data-slot="separator"
      orientation={orientation}
      className={cn(
        // Local fix (ba0e2581): no data-vertical:self-stretch — it stretches
        // flex rows the separator sits in.
        "bg-border shrink-0 data-horizontal:h-px data-horizontal:w-full data-vertical:w-px",
        className
      )}
      {...props}
    />
  );
}

export { Separator };
