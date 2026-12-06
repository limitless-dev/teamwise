import { useCallback, useMemo, useState, useSyncExternalStore } from "react";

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

/** What a row holds under one filter: a value, several, or nothing. */
type FacetValue = string | Array<string> | null | undefined;

/** One thing a table can be filtered by, e.g. its Status column. */
export interface Facet<Row> {
  /** Names the filter group and its chips. */
  label: string;
  /** The row's value or values, as the words the options show. */
  of: (row: Row) => FacetValue;
  /** Names the rows with no value, e.g. "Unassigned", so they can be chosen. */
  none?: string;
  /** Options that come first, in this order; the rest follow by name. */
  order?: Array<string>;
  /** Orders the options some other way than by name, e.g. largest first. */
  sort?: (a: string, b: string) => number;
  /** Words an option for its chip when the bare value would not say enough. */
  chip?: (value: string) => string;
}

export interface FilterGroup<Key extends string> {
  key: Key;
  label: string;
  options: Array<{ value: string; count: number }>;
  /** The options that are on. */
  selected: Array<string>;
}

/** What the filter controls of a table work with; see `useFilters`. */
export interface TableFilters<Key extends string> {
  /** The filters worth offering: those that would tell some rows apart. */
  groups: Array<FilterGroup<Key>>;
  group: (key: Key) => FilterGroup<Key> | null;
  /** Every option that is on, for the chips; `text` is what a chip says. */
  active: Array<{ key: Key; label: string; value: string; text: string }>;
  /** Sets the chosen options of the given filters and leaves the others. */
  apply: (chosen: Partial<Record<Key, Array<string>>>) => void;
  remove: (key: Key, value: string) => void;
  /** Takes off every filter, or only the given one. */
  clear: (key?: Key) => void;
}

const valuesOf = <Row>(facet: Facet<Row>, row: Row): Array<string> => {
  const value = facet.of(row);
  const values = value == null ? [] : Array.isArray(value) ? value : [value];
  return values.length === 0 && facet.none ? [facet.none] : values;
};

/**
 * Filtering for a table whose rows are all in memory. Each facet turns a row
 * into the words it can be filtered by; the options and their counts come
 * from the rows themselves. A row is kept when, for every filter that is on,
 * it has one of the chosen options.
 *
 * A chosen option that no row has any more (a refresh, another tab) is not
 * in effect, and comes back into effect if such a row returns.
 *
 * The facets of a table do not change, so they are read once per set of
 * rows. Facets that read something beside the row (a Repository's
 * Categories) name it as `beside`, and are read again when it changes.
 */
export function useFilters<Row, Key extends string>(
  rows: Array<Row>,
  facets: Record<Key, Facet<Row>>,
  beside?: unknown
): TableFilters<Key> & { filtered: Array<Row> } {
  const [chosen, setChosen] = useState<Partial<Record<Key, Array<string>>>>({});

  return useMemo(() => {
    const keys = Object.keys(facets) as Array<Key>;
    const all = keys.map((key): FilterGroup<Key> => {
      const facet = facets[key];
      const counts = new Map<string, number>();
      for (const row of rows) {
        for (const value of new Set(valuesOf(facet, row))) {
          counts.set(value, (counts.get(value) ?? 0) + 1);
        }
      }
      const rank = (value: string) => {
        if (value === facet.none) return Number.POSITIVE_INFINITY;
        const index = facet.order?.indexOf(value) ?? -1;
        return index === -1 ? (facet.order?.length ?? 0) : index;
      };
      const options = [...counts]
        .map(([value, count]) => ({ value, count }))
        .sort(
          (a, b) =>
            rank(a.value) - rank(b.value) ||
            (facet.sort ?? byText)(a.value, b.value)
        );
      const selected = (chosen[key] ?? []).filter((value) => counts.has(value));
      return { key, label: facet.label, options, selected };
    });
    // A filter whose one option every row has would change nothing.
    const groups = all.filter(
      ({ options }) =>
        options.length > 1 ||
        options.some((option) => option.count < rows.length)
    );
    const on = groups.filter((group) => group.selected.length > 0);
    const filtered =
      on.length === 0
        ? rows
        : rows.filter((row) =>
            on.every((group) =>
              valuesOf(facets[group.key], row).some((value) =>
                group.selected.includes(value)
              )
            )
          );

    return {
      filtered,
      groups,
      group: (key: Key) => groups.find((group) => group.key === key) ?? null,
      active: on.flatMap((group) =>
        group.selected.map((value) => ({
          key: group.key,
          label: group.label,
          value,
          text: facets[group.key].chip?.(value) ?? value,
        }))
      ),
      apply: (next: Partial<Record<Key, Array<string>>>) => {
        setChosen((current) => ({ ...current, ...next }));
      },
      remove: (key: Key, value: string) => {
        setChosen((current) => ({
          ...current,
          [key]: (current[key] ?? []).filter((other) => other !== value),
        }));
      },
      clear: (key?: Key) => {
        setChosen((current) =>
          key === undefined ? {} : { ...current, [key]: [] }
        );
      },
    };
    // The facets are static per table; rows, what the facets read beside
    // them, and the choice drive this.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, chosen, beside]);
}

/** How many rows a page holds: a number, or every row on one page. */
export type PageSize = number | "all";

/** The sizes a table offers, smallest first. */
export const PAGE_SIZES: Array<PageSize> = [10, 20, 50, "all"];

const sizeKey = (name: string) => `teamwise-rows-per-page:${name}`;

// The sizes chosen in this visit, by table name, and who is showing them:
// every table of one name follows the same choice at once. The browser's
// storage carries the choice to the next visit when it is allowed to.
const chosenSizes = new Map<string, string>();
const sizeWatchers = new Map<string, Set<() => void>>();

function readSize(name: string): string | null {
  const chosen = chosenSizes.get(name);
  if (chosen !== undefined) return chosen;
  try {
    return window.localStorage.getItem(sizeKey(name));
  } catch {
    return null;
  }
}

function writeSize(name: string, size: PageSize) {
  chosenSizes.set(name, String(size));
  try {
    window.localStorage.setItem(sizeKey(name), String(size));
  } catch {
    // Private browsing: the choice lasts for this visit only.
  }
  for (const watcher of sizeWatchers.get(name) ?? []) watcher();
}

function watchSize(name: string, watcher: () => void) {
  const watchers = sizeWatchers.get(name) ?? new Set();
  sizeWatchers.set(name, watchers);
  watchers.add(watcher);
  return () => {
    watchers.delete(watcher);
  };
}

const toSize = (stored: string | null): PageSize | null => {
  if (stored === "all") return "all";
  const size = Number(stored);
  return stored !== null && PAGE_SIZES.includes(size) ? size : null;
};

/** What `TablePager` shows and changes; see `usePages`. */
export interface TablePages {
  page: number;
  /** How many pages there are. */
  count: number;
  setPage: (page: number) => void;
  size: PageSize;
  setSize: (size: PageSize) => void;
  /** Positions of the first and last row shown, from 1. */
  from: number;
  to: number;
  total: number;
}

/**
 * One page of rows, and what the pager needs to move between pages and to
 * change how many rows a page holds. With `remember`, the chosen size is
 * kept under that name: every table of that name follows it, and opens the
 * same way on the next visit.
 */
export function usePages<Row>(
  rows: Array<Row>,
  initialSize: PageSize,
  remember?: string
): TablePages & { visible: Array<Row> } {
  const [wanted, setPage] = useState(1);
  const [own, setOwn] = useState<PageSize>(initialSize);
  const stored = useSyncExternalStore(
    useCallback(
      (watcher: () => void) =>
        remember ? watchSize(remember, watcher) : () => undefined,
      [remember]
    ),
    () => (remember ? readSize(remember) : null)
  );
  const size = remember ? (toSize(stored) ?? initialSize) : own;
  const perPage = size === "all" ? Math.max(1, rows.length) : size;
  const count = Math.max(1, Math.ceil(rows.length / perPage));
  // Fewer rows than before (a filter, a refresh) can leave the page past the end.
  const page = Math.min(wanted, count);
  const visible = useMemo(
    () => rows.slice((page - 1) * perPage, page * perPage),
    [rows, page, perPage]
  );
  return {
    visible,
    page,
    count,
    setPage,
    size,
    setSize: (next: PageSize) => {
      // The row at the top of the old page is rarely at the top of a new one.
      setPage(1);
      if (remember) writeSize(remember, next);
      else setOwn(next);
    },
    from: rows.length === 0 ? 0 : (page - 1) * perPage + 1,
    to: Math.min(page * perPage, rows.length),
    total: rows.length,
  };
}

/** What a "show more" control works with; see `useReveal`. */
export interface Revealed<Row> {
  visible: Array<Row>;
  /** The rows `more` would add, in order; empty when everything is shown. */
  next: Array<Row>;
  /** How many rows are not shown yet. */
  hidden: number;
  /** Shows the next stretch of rows. */
  more: () => void;
}

/**
 * The start of a long list and a way to show more of it, for a list that
 * is read on from one end (the timeline) and so has no use for numbered
 * pages. Rows are shown whole until they weigh `step` between them, and
 * `more` adds as much again. A row weighs 1 unless `weigh` says otherwise:
 * a day of the timeline weighs its events, since those are what is drawn.
 *
 * What is kept is the weight asked for, not a number of rows, so a filter
 * that thins the rows brings more of them in to fill the same space.
 */
export function useReveal<Row>(
  rows: Array<Row>,
  step: number,
  weigh: (row: Row) => number = () => 1
): Revealed<Row> {
  const [wanted, setWanted] = useState(step);

  return useMemo(() => {
    /** Where the rows from `start` on first weigh `target`, and what they weigh. */
    const reach = (start: number, target: number) => {
      let end = start;
      let weight = 0;
      while (end < rows.length && weight < target) {
        weight += weigh(rows[end]!);
        end += 1;
      }
      return { end, weight };
    };
    const shown = reach(0, wanted);
    return {
      visible: rows.slice(0, shown.end),
      next: rows.slice(shown.end, reach(shown.end, step).end),
      hidden: rows.length - shown.end,
      more: () => {
        // From what is showing, which can weigh more than was asked for.
        setWanted(shown.weight + step);
      },
    };
    // How a row is weighed is static per list; rows and the choice drive this.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, wanted, step]);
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
