import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@teamwise/ui/lib/utils";

// DGA tag, small size: 24 high, 4px radius, 12/18 medium. The status
// variants are the light tags: a tint, its border, and the status text.
const badgeVariants = cva(
  "group/badge inline-flex h-6 w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-sm border border-transparent px-2 text-xs font-medium whitespace-nowrap transition-colors focus-visible:focus-ring has-data-[icon=inline-end]:pe-1.5 has-data-[icon=inline-start]:ps-1.5 aria-invalid:border-destructive [&>svg]:pointer-events-none [&>svg]:size-3.5!",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground [a]:hover:bg-primary-hover",
        // Neutral
        secondary:
          "border-tag-border bg-tag text-tag-foreground [a]:hover:bg-accent",
        // Neutral, outlined
        outline: "border-tag-outline text-tag-foreground [a]:hover:bg-accent",
        success: "border-success-border bg-success-subtle text-success-strong",
        warning: "border-warning-border bg-warning-subtle text-warning-strong",
        destructive:
          "border-destructive-border bg-destructive-subtle text-destructive-strong",
        info: "border-info-border bg-info-subtle text-info-strong",
        tertiary: "border-tertiary-border bg-tertiary-subtle text-tertiary",
        ghost: "hover:bg-accent",
        link: "text-link underline-offset-4 hover:text-link-hover hover:underline",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

function Badge({
  className,
  variant = "default",
  render,
  ...props
}: useRender.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return useRender({
    defaultTagName: "span",
    props: mergeProps<"span">(
      {
        className: cn(badgeVariants({ variant }), className),
      },
      props
    ),
    render,
    state: {
      slot: "badge",
      variant,
    },
  });
}

export { Badge, badgeVariants };
