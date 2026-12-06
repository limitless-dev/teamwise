import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@teamwise/ui/lib/utils";

// DGA avatar: a circle with a 2px ring in the surface colour, holding the
// person's picture or, without one, their initials. Sizes 24, 32, 40 and 48.
const avatarVariants = cva(
  "border-card bg-secondary text-foreground relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full border-2 uppercase select-none",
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
 *
 * `src` is where the person's picture is, or several places to try in
 * order. The initials show until a picture arrives, and stay when none does.
 */
function Avatar({
  name,
  src,
  size = "default",
  className,
  ...props
}: Omit<React.ComponentProps<"span">, "children"> &
  VariantProps<typeof avatarVariants> & {
    name: string;
    src?: string | ReadonlyArray<string> | null;
  }) {
  const sources = typeof src === "string" ? [src] : (src ?? []);
  const key = sources.join("\n");
  // Which address is being tried, and whether its picture has arrived. Kept
  // with the addresses it was for, so other addresses start again.
  const [progress, setProgress] = React.useState({
    key,
    tried: 0,
    arrived: false,
  });
  const { tried, arrived } =
    progress.key === key ? progress : { tried: 0, arrived: false };
  const address = sources[tried];

  return (
    <span
      data-slot="avatar"
      aria-hidden
      className={cn(avatarVariants({ size }), className)}
      {...props}
    >
      {arrived ? null : initials(name)}
      {address ? (
        <img
          key={address}
          src={address}
          alt=""
          decoding="async"
          draggable={false}
          // DGA's Image type: the picture covers the circle, on the surface
          // colour so a see-through picture has something behind it.
          className={cn(
            "bg-card absolute inset-0 size-full object-cover",
            !arrived && "opacity-0"
          )}
          onLoad={() => {
            setProgress({ key, tried, arrived: true });
          }}
          onError={() => {
            setProgress({ key, tried: tried + 1, arrived: false });
          }}
        />
      ) : null}
    </span>
  );
}

export { Avatar, avatarVariants };
