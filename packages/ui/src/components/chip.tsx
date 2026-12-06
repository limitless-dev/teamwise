import type * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@teamwise/ui/lib/utils";

// DGA chip: 20 / 24 / 32 high, 12px at each side whatever the size, 4px
// between the text and an icon. Selected is a filled chip.
const chipVariants = cva(
  "focus-visible:focus-ring disabled:bg-disabled disabled:text-disabled-foreground inline-flex shrink-0 items-center justify-center gap-1 px-3 whitespace-nowrap transition-colors outline-none select-none disabled:pointer-events-none [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary:
          "bg-primary-subtle text-chip-primary-foreground hover:bg-chip-primary-hover active:bg-chip-primary-pressed data-filled:bg-primary data-filled:text-primary-foreground data-filled:hover:bg-primary-hover data-filled:active:bg-primary-pressed",
        neutral:
          "bg-secondary text-foreground hover:bg-secondary-hover active:bg-chip-neutral-pressed data-filled:bg-chip-neutral-selected data-filled:text-chip-neutral-selected-foreground data-filled:hover:bg-chip-neutral-selected",
      },
      size: {
        sm: "text-2xs h-5 font-semibold [&_svg]:size-2.5",
        default: "h-6 text-xs font-medium [&_svg]:size-3.5",
        lg: "h-8 text-base font-medium [&_svg]:size-4.5",
      },
      rounded: {
        false: "rounded-sm",
        true: "rounded-full",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "default",
      rounded: false,
    },
  }
);

/**
 * A small button that names one thing: a choice that can be on or off, or a
 * filter that is on and goes away when pressed. Put an icon after the text
 * for what pressing does (an X to remove, a plus to add).
 */
function Chip({
  className,
  variant,
  size,
  rounded,
  selected = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof chipVariants> & {
    /** Draws the chip filled. A chip that toggles also wants `aria-pressed`. */
    selected?: boolean;
  }) {
  return (
    <button
      type="button"
      data-slot="chip"
      data-filled={selected ? "" : undefined}
      className={cn(chipVariants({ variant, size, rounded }), className)}
      {...props}
    />
  );
}

export { Chip, chipVariants };
