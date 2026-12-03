import type * as React from "react";
import { Input as InputPrimitive } from "@base-ui/react/input";

import { cn } from "@teamwise/ui/lib/utils";

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <InputPrimitive
      type={type}
      data-slot="input"
      // DGA text input: 40 high, form-field border, and on focus a 2px
      // bar along the bottom instead of a ring.
      className={cn(
        "border-input bg-card text-foreground placeholder:text-muted-foreground hover:border-input-hover focus-visible:border-input aria-invalid:border-destructive read-only:border-border disabled:border-border disabled:text-disabled-foreground disabled:placeholder:text-disabled-foreground file:text-foreground h-10 w-full min-w-0 rounded-sm border py-1 ps-2 pe-4 text-base transition-[border-color,box-shadow] outline-none file:inline-flex file:h-7 file:border-0 file:bg-transparent file:text-sm file:font-medium read-only:shadow-none focus-visible:shadow-[inset_0_-2px_0_0_var(--input-focus),var(--shadow-md)] disabled:pointer-events-none disabled:cursor-not-allowed disabled:shadow-none aria-invalid:focus-visible:shadow-[inset_0_-2px_0_0_var(--destructive),var(--shadow-md)]",
        className
      )}
      {...props}
    />
  );
}

/**
 * A text input with DGA's prefix or suffix: a block of text or an icon
 * attached to the start or end of the field. The group draws the field's
 * border and focus bar; the `Input` inside it goes bare.
 */
function InputGroup({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="input-group"
      className={cn(
        "border-input bg-card hover:border-input-hover has-aria-invalid:border-destructive has-[input:disabled]:border-border after:bg-input-focus has-aria-invalid:after:bg-destructive relative flex h-10 w-full min-w-0 overflow-hidden rounded-sm border transition-[border-color,box-shadow] after:pointer-events-none after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:opacity-0 focus-within:shadow-md focus-within:after:opacity-100 has-[input:disabled]:shadow-none [&>[data-slot=input]]:h-full [&>[data-slot=input]]:flex-1 [&>[data-slot=input]]:rounded-none [&>[data-slot=input]]:border-0 [&>[data-slot=input]]:bg-transparent [&>[data-slot=input]]:shadow-none!",
        className
      )}
      {...props}
    />
  );
}

/** The prefix or suffix itself. "solid" is the grey block, "subtle" has none. */
function InputAffix({
  className,
  variant = "solid",
  ...props
}: React.ComponentProps<"span"> & { variant?: "solid" | "subtle" }) {
  return (
    <span
      data-slot="input-affix"
      data-variant={variant}
      className={cn(
        "text-muted-foreground data-[variant=solid]:bg-secondary flex shrink-0 items-center gap-1 px-4 py-0.5 text-base whitespace-nowrap select-none [&_svg:not([class*='size-'])]:size-5",
        className
      )}
      {...props}
    />
  );
}

export { Input, InputGroup, InputAffix };
