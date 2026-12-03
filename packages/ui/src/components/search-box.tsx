import type * as React from "react";
import { SearchIcon, XIcon } from "lucide-react";

import { cn } from "@teamwise/ui/lib/utils";

type SearchBoxProps = Omit<React.ComponentProps<"input">, "type" | "size"> & {
  size?: "sm" | "default";
  /** Shown as a clear button while there is text to clear. */
  onClear?: () => void;
};

/**
 * DGA search box: a text field with a search icon before the text and a
 * clear button after it. Focus is the field's bottom bar, not a ring.
 */
function SearchBox({
  className,
  size = "default",
  value,
  onClear,
  disabled,
  ...props
}: SearchBoxProps) {
  const hasText = typeof value === "string" ? value.length > 0 : Boolean(value);
  return (
    <div
      data-slot="search-box"
      data-size={size}
      className={cn(
        "border-input bg-card hover:border-input-hover has-[input:disabled]:border-border after:bg-input-focus relative flex min-w-48 items-center gap-2 rounded-sm border ps-2 pe-4 transition-[border-color,box-shadow] after:pointer-events-none after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:rounded-b-sm after:opacity-0 focus-within:shadow-md focus-within:after:opacity-100 has-[input:disabled]:shadow-none data-[size=default]:h-10 data-[size=default]:text-base data-[size=sm]:h-8 data-[size=sm]:text-sm",
        className
      )}
    >
      <SearchIcon
        aria-hidden
        className={cn(
          "size-5 shrink-0",
          disabled ? "text-disabled-foreground" : "text-foreground"
        )}
      />
      <input
        type="search"
        data-slot="search-box-field"
        value={value}
        disabled={disabled}
        className="text-foreground placeholder:text-muted-foreground disabled:text-disabled-foreground h-full w-full min-w-0 flex-1 bg-transparent outline-none disabled:cursor-not-allowed [&::-webkit-search-cancel-button]:appearance-none"
        {...props}
      />
      {hasText && onClear && !disabled ? (
        <button
          type="button"
          aria-label="Clear search"
          className="text-foreground hover:bg-accent active:bg-pressed focus-visible:focus-ring-inset -me-2 grid size-7 shrink-0 place-items-center rounded-sm outline-none"
          onClick={onClear}
        >
          <XIcon aria-hidden className="size-5" />
        </button>
      ) : null}
    </div>
  );
}

export { SearchBox };
export type { SearchBoxProps };
