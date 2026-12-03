import type * as React from "react";
import { ChevronDownIcon } from "lucide-react";

import { cn } from "@teamwise/ui/lib/utils";

type NativeSelectProps = Omit<React.ComponentProps<"select">, "size"> & {
  size?: "sm" | "default";
};

function NativeSelect({
  className,
  size = "default",
  ...props
}: NativeSelectProps) {
  return (
    <div
      className={cn("group/native-select relative w-fit", className)}
      data-slot="native-select-wrapper"
      data-size={size}
    >
      <select
        data-slot="native-select"
        data-size={size}
        className="border-input bg-card text-foreground placeholder:text-muted-foreground hover:border-input-hover focus-visible:border-input aria-invalid:border-destructive read-only:border-border disabled:border-border disabled:text-disabled-foreground disabled:placeholder:text-disabled-foreground h-10 w-full min-w-0 appearance-none rounded-sm border py-1 ps-4 pe-10 text-base transition-[border-color,box-shadow] outline-none select-none read-only:shadow-none focus-visible:shadow-[inset_0_-2px_0_0_var(--input-focus),var(--shadow-md)] disabled:pointer-events-none disabled:cursor-not-allowed disabled:shadow-none aria-invalid:focus-visible:shadow-[inset_0_-2px_0_0_var(--destructive),var(--shadow-md)] data-[size=sm]:h-8 data-[size=sm]:ps-3 data-[size=sm]:pe-8 data-[size=sm]:text-sm"
        {...props}
      />
      <ChevronDownIcon
        className="text-foreground group-has-[select:disabled]/native-select:text-disabled-foreground pointer-events-none absolute end-3 top-1/2 size-5 -translate-y-1/2 select-none group-data-[size=sm]/native-select:end-2 group-data-[size=sm]/native-select:size-4"
        aria-hidden="true"
        data-slot="native-select-icon"
      />
    </div>
  );
}

function NativeSelectOption({
  className,
  ...props
}: React.ComponentProps<"option">) {
  return (
    <option
      data-slot="native-select-option"
      className={cn("bg-[Canvas] text-[CanvasText]", className)}
      {...props}
    />
  );
}

function NativeSelectOptGroup({
  className,
  ...props
}: React.ComponentProps<"optgroup">) {
  return (
    <optgroup
      data-slot="native-select-optgroup"
      className={cn("bg-[Canvas] text-[CanvasText]", className)}
      {...props}
    />
  );
}

export { NativeSelect, NativeSelectOptGroup, NativeSelectOption };
