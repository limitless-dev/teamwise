import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@teamwise/ui/lib/utils";

// DGA skeleton: a faint grey gradient that sweeps from side to side. The
// shapes are its four: a line of text, a rectangle (a field or a button), a
// circle and a square. Circles, squares and unsized shapes take their size
// from the caller's classes.
const skeletonVariants = cva("skeleton-shimmer block", {
  variants: {
    shape: {
      rectangle: "rounded-sm",
      line: "rounded-md",
      circle: "aspect-square rounded-full",
      square: "aspect-square",
    },
    size: {
      none: "",
      sm: "",
      default: "",
      lg: "",
    },
  },
  compoundVariants: [
    { shape: "line", size: "sm", className: "h-3.5" },
    { shape: "line", size: "default", className: "h-3.5" },
    { shape: "line", size: "lg", className: "h-[22px]" },
    { shape: "rectangle", size: "sm", className: "h-6" },
    { shape: "rectangle", size: "default", className: "h-8" },
    { shape: "rectangle", size: "lg", className: "h-10" },
  ],
  defaultVariants: { shape: "rectangle", size: "none" },
});

function Skeleton({
  className,
  shape = "rectangle",
  size = "none",
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof skeletonVariants>) {
  return (
    <div
      data-slot="skeleton"
      data-shape={shape}
      className={cn(skeletonVariants({ shape, size }), className)}
      {...props}
    />
  );
}

export { Skeleton, skeletonVariants };
