import { useId } from "react";

import { cn, Pagination, SelectInput } from "@teamwise/ui";

import { PAGE_SIZES, type PageSize, type TablePages } from "@/hooks/use-table";

const toValue = (size: PageSize) => String(size);
const fromValue = (value: string): PageSize =>
  value === "all" ? "all" : Number(value);

/**
 * The foot of a paged table: which rows are showing, how many rows a page
 * holds, and the pages. Nothing while the table fits the smallest page.
 */
export function TablePager({
  pages,
  noun,
  per = "Rows per page",
  className,
}: {
  /** From `usePages`. */
  pages: TablePages;
  /** What a row is, in the plural: "issues". */
  noun: string;
  /** Names the size choice when a page holds something other than rows. */
  per?: string;
  className?: string;
}) {
  const label = useId();
  const smallest = PAGE_SIZES.find((size) => size !== "all");
  if (typeof smallest === "number" && pages.total <= smallest) return null;
  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t px-(--card-spacing) py-3",
        className
      )}
    >
      <span className="text-muted-foreground text-sm tabular-nums">
        {pages.from} to {pages.to} of {pages.total} {noun}
      </span>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div className="flex items-center gap-2 text-sm">
          <span id={label} className="text-muted-foreground">
            {per}
          </span>
          <SelectInput
            size="sm"
            aria-labelledby={label}
            className="w-20"
            value={toValue(pages.size)}
            onValueChange={(value) => {
              pages.setSize(fromValue(value));
            }}
            options={PAGE_SIZES.map((size) => ({
              value: toValue(size),
              label: size === "all" ? "All" : String(size),
            }))}
          />
        </div>
        <Pagination
          page={pages.page}
          count={pages.count}
          onPageChange={pages.setPage}
        />
      </div>
    </div>
  );
}
