"use client";

import type * as React from "react";

import { cn } from "@teamwise/ui/lib/utils";

function Label({ className, ...props }: React.ComponentProps<"label">) {
  return (
    <label
      data-slot="label"
      className={cn(
        "text-foreground group-data-[disabled=true]:text-disabled-foreground peer-disabled:text-disabled-foreground flex items-center gap-1 text-sm leading-5 font-normal select-none group-data-[disabled=true]:pointer-events-none peer-disabled:cursor-not-allowed",
        className
      )}
      {...props}
    />
  );
}

export { Label };
