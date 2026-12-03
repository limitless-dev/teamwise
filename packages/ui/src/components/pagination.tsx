import type * as React from "react";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";

import { cn } from "@teamwise/ui/lib/utils";

/** The page numbers to show: first, last, the current page and its neighbours. */
function pageItems(page: number, count: number): Array<number | "gap"> {
  const wanted = new Set([1, count, page - 1, page, page + 1]);
  const pages = [...wanted]
    .filter((value) => value >= 1 && value <= count)
    .sort((a, b) => a - b);
  const items: Array<number | "gap"> = [];
  let previous = 0;
  for (const value of pages) {
    if (value - previous === 2) items.push(previous + 1);
    else if (value - previous > 2) items.push("gap");
    items.push(value);
    previous = value;
  }
  return items;
}

const item =
  "text-foreground hover:bg-accent active:bg-pressed disabled:text-disabled-foreground focus-visible:focus-ring-inset relative grid size-8 place-items-center rounded-sm text-base tabular-nums transition-colors outline-none disabled:pointer-events-none [&_svg]:size-5";

/**
 * DGA pagination: previous, the page numbers, next. The current page is
 * marked with the brand bar under it, as a selected tab is.
 */
function Pagination({
  page,
  count,
  onPageChange,
  className,
  ...props
}: Omit<React.ComponentProps<"nav">, "children"> & {
  /** The current page, from 1. */
  page: number;
  /** How many pages there are. */
  count: number;
  onPageChange: (page: number) => void;
}) {
  if (count <= 1) return null;
  return (
    <nav
      aria-label="Pagination"
      data-slot="pagination"
      className={cn("flex", className)}
      {...props}
    >
      <ul className="flex items-center gap-2">
        <li>
          <button
            type="button"
            aria-label="Previous page"
            disabled={page <= 1}
            className={item}
            onClick={() => {
              onPageChange(page - 1);
            }}
          >
            <ChevronLeftIcon aria-hidden className="rtl:rotate-180" />
          </button>
        </li>
        {pageItems(page, count).map((value, index) =>
          value === "gap" ? (
            <li
              // A gap has no identity of its own; its place in the row is it.
              key={`gap-${index}`}
              aria-hidden
              className="text-foreground grid size-8 place-items-center text-base"
            >
              …
            </li>
          ) : (
            <li key={value}>
              <button
                type="button"
                aria-label={`Page ${value}`}
                aria-current={value === page ? "page" : undefined}
                className={cn(
                  item,
                  "aria-[current=page]:after:bg-primary aria-[current=page]:after:absolute aria-[current=page]:after:inset-x-1 aria-[current=page]:after:-bottom-px aria-[current=page]:after:h-[3px] aria-[current=page]:after:rounded-full"
                )}
                onClick={() => {
                  onPageChange(value);
                }}
              >
                {value}
              </button>
            </li>
          )
        )}
        <li>
          <button
            type="button"
            aria-label="Next page"
            disabled={page >= count}
            className={item}
            onClick={() => {
              onPageChange(page + 1);
            }}
          >
            <ChevronRightIcon aria-hidden className="rtl:rotate-180" />
          </button>
        </li>
      </ul>
    </nav>
  );
}

export { Pagination, pageItems };
