"use client";

import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@teamwise/ui/lib/utils";

// DGA button: 40 / 32 / 24 high, 4px radius, medium weight. Disabled is its
// own fill and text colour rather than a faded copy of the variant, and the
// focus ring is drawn inside the button's box.
const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-sm border border-transparent bg-clip-padding font-medium whitespace-nowrap transition-colors outline-none select-none focus-visible:focus-ring-inset disabled:pointer-events-none disabled:text-disabled-foreground aria-invalid:border-destructive [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        // Primary
        default:
          "bg-primary text-primary-foreground hover:bg-primary-hover focus-visible:focus-ring-filled active:bg-primary-pressed aria-expanded:bg-primary-hover disabled:bg-disabled",
        // Neutral: DGA's black button, as on the Filter trigger
        neutral:
          "bg-neutral-solid text-neutral-solid-foreground hover:bg-neutral-solid-hover focus-visible:focus-ring-filled active:bg-neutral-solid-pressed aria-expanded:bg-neutral-solid-hover disabled:bg-disabled",
        // Secondary, outline
        outline:
          "border-border bg-transparent text-foreground hover:bg-accent active:bg-pressed aria-expanded:bg-accent disabled:border-border disabled:bg-transparent",
        // Secondary, solid
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-secondary-hover active:bg-secondary-hover aria-expanded:bg-secondary-hover disabled:bg-disabled",
        // Subtle
        ghost:
          "bg-transparent text-foreground hover:bg-accent active:bg-pressed aria-expanded:bg-accent disabled:bg-transparent",
        // Destructive, primary
        destructive:
          "bg-destructive-solid text-primary-foreground hover:bg-destructive-solid-hover focus-visible:focus-ring-filled active:bg-destructive-solid-pressed disabled:bg-disabled",
        link: "text-link underline-offset-4 hover:text-link-hover hover:underline disabled:bg-transparent",
      },
      size: {
        default:
          "h-10 gap-1 px-4 text-base has-data-[icon=inline-end]:pe-3 has-data-[icon=inline-start]:ps-3 [&_svg:not([class*='size-'])]:size-5",
        xs: "h-6 gap-1 px-2 text-xs has-data-[icon=inline-end]:pe-1.5 has-data-[icon=inline-start]:ps-1.5 [&_svg:not([class*='size-'])]:size-3.5",
        sm: "h-8 gap-1 px-3 text-sm has-data-[icon=inline-end]:pe-2.5 has-data-[icon=inline-start]:ps-2.5 [&_svg:not([class*='size-'])]:size-4",
        lg: "h-10 gap-1 px-4 text-base has-data-[icon=inline-end]:pe-3 has-data-[icon=inline-start]:ps-3 [&_svg:not([class*='size-'])]:size-5",
        icon: "size-10 [&_svg:not([class*='size-'])]:size-5",
        "icon-xs": "size-6 [&_svg:not([class*='size-'])]:size-3.5",
        "icon-sm": "size-8 [&_svg:not([class*='size-'])]:size-4",
        "icon-lg": "size-10 [&_svg:not([class*='size-'])]:size-5",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

function Button({
  className,
  variant = "default",
  size = "default",
  render,
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      // Local patch (c1ffe80e): forward Base UI's render prop with
      // nativeButton=false so Button can render as a Link etc.
      {...(render ? { render, nativeButton: false } : {})}
      {...props}
    />
  );
}

export { Button, buttonVariants };
