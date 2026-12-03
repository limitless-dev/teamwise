import { useMemo, useState } from "react";

type Direction = "asc" | "desc";

/**
 * Sorting for a table whose rows are all in memory. Each sortable column
 * names a comparator. A heading cycles ascending, descending, then back to
 * the order the rows came in, which is the screen's own considered order.
 */
export function useSort<Row, Key extends string>(
  rows: Array<Row>,
  compare: Record<Key, (a: Row, b: Row) => number>
) {
  const [sort, setSort] = useState<{ key: Key; direction: Direction } | null>(
    null
  );

  const sorted = useMemo(() => {
    if (!sort) return rows;
    const by = compare[sort.key];
    const sign = sort.direction === "asc" ? 1 : -1;
    return [...rows].sort((a, b) => sign * by(a, b));
    // The comparators are static per table; rows and the choice drive this.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, sort]);

  return {
    sorted,
    /** Props for the `TableSortHead` of one column. */
    head: (key: Key) => ({
      direction: sort?.key === key ? sort.direction : null,
      onSort: () => {
        setSort((current) =>
          current?.key !== key
            ? { key, direction: "asc" }
            : current.direction === "asc"
              ? { key, direction: "desc" }
              : null
        );
      },
    }),
  };
}

/** One page of rows, and what `Pagination` needs to move between pages. */
export function usePages<Row>(rows: Array<Row>, size: number) {
  const [wanted, setPage] = useState(1);
  const count = Math.max(1, Math.ceil(rows.length / size));
  // Fewer rows than before (a filter, a refresh) can leave the page past the end.
  const page = Math.min(wanted, count);
  const visible = useMemo(
    () => rows.slice((page - 1) * size, page * size),
    [rows, page, size]
  );
  return { visible, page, count, setPage };
}

/** Compares text the way a person would: case and accents aside, 2 before 10. */
export const byText = (a: string, b: string) =>
  a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });

/** Compares values that may be missing; the missing ones go last. */
export function byMaybe<Value>(
  a: Value | null | undefined,
  b: Value | null | undefined,
  compare: (a: Value, b: Value) => number
): number {
  if (a == null && b == null) return 0;
  if (a == null) return 1;
  if (b == null) return -1;
  return compare(a, b);
}
