import type * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@teamwise/ui/lib/utils";

// DGA avatar: a circle with a 2px ring in the surface colour, holding the
// person's initials. Sizes 24, 32, 40 and 48.
const avatarVariants = cva(
  "border-card bg-secondary text-foreground inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border-2 uppercase select-none",
  {
    variants: {
      size: {
        xs: "text-2xs size-6 font-bold",
        sm: "size-8 text-xs font-semibold",
        default: "size-10 text-sm font-semibold",
        lg: "size-12 text-base font-medium",
      },
    },
    defaultVariants: { size: "default" },
  }
);

/** The first letters of the first and last words of a name. */
function initials(name: string): string {
  const words = name
    .replace(/\(.*?\)/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  const first = words[0]?.[0] ?? "";
  const last = words.length > 1 ? (words[words.length - 1]?.[0] ?? "") : "";
  return `${first}${last}`;
}

/**
 * Shown beside the person's name, so it is hidden from assistive technology
 * unless it stands alone (pass `aria-hidden={false}` and a `title`).
 */
function Avatar({
  name,
  size = "default",
  className,
  ...props
}: Omit<React.ComponentProps<"span">, "children"> &
  VariantProps<typeof avatarVariants> & { name: string }) {
  return (
    <span
      data-slot="avatar"
      aria-hidden
      className={cn(avatarVariants({ size }), className)}
      {...props}
    >
      {initials(name)}
    </span>
  );
}

export { Avatar, avatarVariants };
