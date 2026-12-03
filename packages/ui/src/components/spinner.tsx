import { cn } from "@teamwise/ui/lib/utils";

/** DGA's seven loader sizes, 20 to 44px. */
const SIZE = {
  "2xs": "size-5",
  xs: "size-6",
  sm: "size-7",
  md: "size-8",
  lg: "size-9",
  xl: "size-10",
  "2xl": "size-11",
} as const;

/** The ring, then the arc. "current" follows the text it sits in. */
const TONE = {
  current: ["stroke-current opacity-20", "stroke-current"],
  neutral: ["stroke-muted", "stroke-foreground"],
  primary: ["stroke-muted", "stroke-primary"],
  "on-color": ["stroke-white/30", "stroke-white"],
} as const;

/**
 * DGA's loading indicator: a ring with a quarter arc turning on it, both a
 * tenth of the diameter thick. Without a size it is 16px for use in a line
 * of text or a button; a class can set any other size.
 */
function Spinner({
  className,
  size,
  tone = "current",
  ...props
}: React.ComponentProps<"svg"> & {
  size?: keyof typeof SIZE;
  tone?: keyof typeof TONE;
}) {
  const [track, arc] = TONE[tone];
  return (
    <svg
      data-slot="spinner"
      role="status"
      aria-label="Loading"
      viewBox="0 0 32 32"
      fill="none"
      strokeWidth="3.04"
      strokeLinecap="round"
      className={cn(
        "animate-spin [animation-duration:0.6s]",
        size ? SIZE[size] : "size-4",
        className
      )}
      {...props}
    >
      <circle cx="16" cy="16" r="14.48" className={track} />
      <path d="M16 1.52A14.48 14.48 0 0 1 30.48 16" className={arc} />
    </svg>
  );
}

export { Spinner };
