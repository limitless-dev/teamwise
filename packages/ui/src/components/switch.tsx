"use client";

import { Switch as SwitchPrimitive } from "@base-ui/react/switch";

import { cn } from "@teamwise/ui/lib/utils";

function Switch({
  className,
  size = "default",
  ...props
}: SwitchPrimitive.Root.Props & {
  size?: "sm" | "default";
}) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      data-size={size}
      // DGA switch: a 48 by 24 track with a 16px knob. Off is an outlined
      // track with a dark knob; on is the brand fill with a white knob.
      className={cn(
        "peer group/switch border-foreground bg-card data-checked:border-primary data-checked:bg-primary hover:data-checked:border-primary-hover hover:data-checked:bg-primary-hover aria-invalid:border-destructive data-disabled:border-disabled-foreground data-checked:data-disabled:bg-disabled-foreground focus-visible:focus-ring relative inline-flex shrink-0 items-center rounded-full border transition-colors outline-none group-has-[:focus-visible]/field-label:outline-none after:absolute after:-inset-x-3 after:-inset-y-2 data-disabled:cursor-not-allowed data-disabled:bg-transparent data-[size=default]:h-6 data-[size=default]:w-12 data-[size=sm]:h-4 data-[size=sm]:w-8",
        className
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className="bg-foreground data-checked:bg-primary-foreground group-data-disabled/switch:bg-disabled-foreground group-data-disabled/switch:data-checked:bg-card pointer-events-none block rounded-full transition-transform group-data-[size=default]/switch:ms-[3px] group-data-[size=default]/switch:size-4 group-data-[size=sm]/switch:ms-0.5 group-data-[size=sm]/switch:size-2.5 data-checked:shadow-sm group-data-[size=default]/switch:data-checked:translate-x-6 group-data-[size=sm]/switch:data-checked:translate-x-4 rtl:group-data-[size=default]/switch:data-checked:-translate-x-6 rtl:group-data-[size=sm]/switch:data-checked:-translate-x-4"
      />
    </SwitchPrimitive.Root>
  );
}

export { Switch };
