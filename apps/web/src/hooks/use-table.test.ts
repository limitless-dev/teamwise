import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { pageItems } from "@teamwise/ui";

import {
  byMaybe,
  byText,
  useFilters,
  usePages,
  useReveal,
  useSort,
  type Facet,
} from "./use-table";

const rows = [
  { key: "ATLAS-10", points: 3 as number | null },
  { key: "ATLAS-2", points: null },
  { key: "ATLAS-7", points: 8 },
];
const compare = {
  key: (a: (typeof rows)[number], b: (typeof rows)[number]) =>
    byText(a.key, b.key),
  points: (a: (typeof rows)[number], b: (typeof rows)[number]) =>
    byMaybe(a.points, b.points, (x, y) => x - y),
};

describe("useSort", () => {
  it("keeps the given order until a heading is pressed", () => {
    const { result } = renderHook(() => useSort(rows, compare));
    expect(result.current.sorted.map((row) => row.key)).toEqual([
      "ATLAS-10",
      "ATLAS-2",
      "ATLAS-7",
    ]);
    expect(result.current.head("key").direction).toBeNull();
  });

  it("cycles a heading through ascending, descending and back", () => {
    const { result } = renderHook(() => useSort(rows, compare));
    const keys = () => result.current.sorted.map((row) => row.key);

    act(() => {
      result.current.head("key").onSort();
    });
    expect(result.current.head("key").direction).toBe("asc");
    expect(keys()).toEqual(["ATLAS-2", "ATLAS-7", "ATLAS-10"]);

    act(() => {
      result.current.head("key").onSort();
    });
    expect(result.current.head("key").direction).toBe("desc");
    expect(keys()).toEqual(["ATLAS-10", "ATLAS-7", "ATLAS-2"]);

    act(() => {
      result.current.head("key").onSort();
    });
    expect(result.current.head("key").direction).toBeNull();
    expect(keys()).toEqual(["ATLAS-10", "ATLAS-2", "ATLAS-7"]);
  });

  it("puts rows without a value last when ascending", () => {
    const { result } = renderHook(() => useSort(rows, compare));
    act(() => {
      result.current.head("points").onSort();
    });
    expect(result.current.sorted.map((row) => row.points)).toEqual([
      3,
      8,
      null,
    ]);
  });
});

describe("usePages", () => {
  const many = Array.from({ length: 45 }, (_, index) => index + 1);

  it("shows one page of rows and counts the pages", () => {
    const { result } = renderHook(() => usePages(many, 20));
    expect(result.current.count).toBe(3);
    expect(result.current.visible).toHaveLength(20);
    act(() => {
      result.current.setPage(3);
    });
    expect(result.current.visible).toEqual([41, 42, 43, 44, 45]);
  });

  it("falls back to the last page when the rows shrink", () => {
    const { result, rerender } = renderHook(({ list }) => usePages(list, 20), {
      initialProps: { list: many },
    });
    act(() => {
      result.current.setPage(3);
    });
    rerender({ list: many.slice(0, 25) });
    expect(result.current.page).toBe(2);
    expect(result.current.visible).toEqual([21, 22, 23, 24, 25]);
  });

  it("changes how many rows a page holds, back on the first page", () => {
    const { result } = renderHook(() => usePages(many, 10));
    act(() => {
      result.current.setPage(4);
    });
    expect([result.current.from, result.current.to]).toEqual([31, 40]);

    act(() => {
      result.current.setSize(20);
    });
    expect(result.current.page).toBe(1);
    expect(result.current.count).toBe(3);
    expect([result.current.from, result.current.to]).toEqual([1, 20]);
  });

  it("puts every row on one page when asked for all", () => {
    const { result } = renderHook(() => usePages(many, 10));
    act(() => {
      result.current.setSize("all");
    });
    expect(result.current.count).toBe(1);
    expect(result.current.visible).toHaveLength(45);
    expect(result.current.to).toBe(45);
  });

  it("remembers the chosen size under the table's name", () => {
    window.localStorage.clear();
    const first = renderHook(() => usePages(many, 10, "issues"));
    act(() => {
      first.result.current.setSize(50);
    });
    first.unmount();

    const again = renderHook(() => usePages(many, 10, "issues"));
    expect(again.result.current.size).toBe(50);
    // Another table keeps its own.
    const other = renderHook(() => usePages(many, 20, "merge-requests"));
    expect(other.result.current.size).toBe(20);
  });

  it("changes every table of one name together", () => {
    const one = renderHook(() => usePages(many, 10, "shared"));
    const two = renderHook(() => usePages(many.slice(0, 30), 10, "shared"));
    act(() => {
      one.result.current.setSize(20);
    });
    expect(two.result.current.size).toBe(20);
    expect(two.result.current.count).toBe(2);
  });
});

describe("useReveal", () => {
  const numbered = Array.from({ length: 25 }, (_, index) => index + 1);

  it("starts with one stretch and adds one each time more is asked for", () => {
    const { result } = renderHook(() => useReveal(numbered, 10));
    expect(result.current.visible).toEqual(numbered.slice(0, 10));
    expect(result.current.next).toEqual(numbered.slice(10, 20));
    expect(result.current.hidden).toBe(15);

    act(() => {
      result.current.more();
    });
    expect(result.current.visible).toHaveLength(20);
    expect(result.current.next).toEqual(numbered.slice(20));

    act(() => {
      result.current.more();
    });
    expect(result.current.visible).toEqual(numbered);
    expect(result.current.next).toEqual([]);
    expect(result.current.hidden).toBe(0);
  });

  it("shows rows whole until they weigh a stretch between them", () => {
    // Days of a timeline, by how many events each holds.
    const days = [4, 5, 3, 1, 9, 2, 2];
    const { result } = renderHook(() => useReveal(days, 10, (day) => day));
    // 4 + 5 is short of ten events, so the third day comes whole.
    expect(result.current.visible).toEqual([4, 5, 3]);
    expect(result.current.next).toEqual([1, 9]);

    act(() => {
      result.current.more();
    });
    expect(result.current.visible).toEqual([4, 5, 3, 1, 9]);
    expect(result.current.hidden).toBe(2);
  });

  it("keeps what was asked for when the rows are filtered or re-read", () => {
    const { result, rerender } = renderHook(({ rows }) => useReveal(rows, 10), {
      initialProps: { rows: numbered },
    });
    act(() => {
      result.current.more();
    });

    // A filter thins the rows: later ones come in to fill the same space.
    const even = numbered.filter((row) => row % 2 === 0);
    rerender({ rows: even });
    expect(result.current.visible).toEqual(even);
    expect(result.current.hidden).toBe(0);

    rerender({ rows: [...numbered] });
    expect(result.current.visible).toHaveLength(20);
  });
});

describe("pageItems", () => {
  it("lists every page when there are few", () => {
    expect(pageItems(2, 4)).toEqual([1, 2, 3, 4]);
  });

  it("keeps the ends and the current page's neighbours, with gaps", () => {
    expect(pageItems(6, 12)).toEqual([1, "gap", 5, 6, 7, "gap", 12]);
  });

  it("fills a gap of one page with that page", () => {
    expect(pageItems(3, 10)).toEqual([1, 2, 3, 4, "gap", 10]);
  });
});

interface Issue {
  key: string;
  status: string;
  assignee: string | null;
  flags: Array<string>;
}
const issues: Array<Issue> = [
  { key: "A-1", status: "To Do", assignee: "Nora", flags: [] },
  { key: "A-2", status: "In Progress", assignee: "Omar", flags: ["Blocked"] },
  { key: "A-3", status: "In Progress", assignee: null, flags: [] },
  {
    key: "A-4",
    status: "Done",
    assignee: "Nora",
    flags: ["Stalled", "Blocked"],
  },
];
const facets = {
  status: { label: "Status", of: (issue) => issue.status },
  assignee: {
    label: "Assignee",
    of: (issue) => issue.assignee,
    none: "Unassigned",
  },
  flags: {
    label: "Flags",
    of: (issue) => issue.flags,
    order: ["Stalled", "Blocked"],
  },
} satisfies Record<string, Facet<Issue>>;

describe("useFilters", () => {
  const keys = (rows: Array<Issue>) => rows.map((row) => row.key);

  it("offers the values the rows hold, counted, with the missing one last", () => {
    const { result } = renderHook(() => useFilters(issues, facets));
    expect(keys(result.current.filtered)).toEqual(["A-1", "A-2", "A-3", "A-4"]);
    expect(result.current.group("assignee")?.options).toEqual([
      { value: "Nora", count: 2 },
      { value: "Omar", count: 1 },
      { value: "Unassigned", count: 1 },
    ]);
    // The facet's own order comes before the alphabet.
    expect(result.current.group("flags")?.options).toEqual([
      { value: "Stalled", count: 1 },
      { value: "Blocked", count: 2 },
    ]);
  });

  it("orders options and words chips the facet's own way when it says how", () => {
    const sized = [1, 13, 5, 5].map((points) => ({ points }));
    const { result } = renderHook(() =>
      useFilters(sized, {
        points: {
          label: "Points",
          of: (row: { points: number }) => String(row.points),
          sort: (a, b) => Number(b) - Number(a),
          chip: (value) => `${value} points`,
        },
      })
    );
    expect(
      result.current.group("points")?.options.map((option) => option.value)
    ).toEqual(["13", "5", "1"]);

    act(() => {
      result.current.apply({ points: ["13"] });
    });
    expect(result.current.active.map((chip) => chip.text)).toEqual([
      "13 points",
    ]);
  });

  it("keeps a row that has any chosen option of every filter that is on", () => {
    const { result } = renderHook(() => useFilters(issues, facets));
    act(() => {
      result.current.apply({ status: ["In Progress", "Done"] });
    });
    expect(keys(result.current.filtered)).toEqual(["A-2", "A-3", "A-4"]);

    act(() => {
      result.current.apply({ assignee: ["Unassigned", "Nora"] });
    });
    expect(keys(result.current.filtered)).toEqual(["A-3", "A-4"]);
    expect(result.current.active).toEqual([
      {
        key: "status",
        label: "Status",
        value: "In Progress",
        text: "In Progress",
      },
      { key: "status", label: "Status", value: "Done", text: "Done" },
      {
        key: "assignee",
        label: "Assignee",
        value: "Unassigned",
        text: "Unassigned",
      },
      { key: "assignee", label: "Assignee", value: "Nora", text: "Nora" },
    ]);
  });

  it("takes off one option, one filter, or all of them", () => {
    const { result } = renderHook(() => useFilters(issues, facets));
    act(() => {
      result.current.apply({ status: ["Done", "To Do"], flags: ["Blocked"] });
    });
    expect(keys(result.current.filtered)).toEqual(["A-4"]);

    act(() => {
      result.current.remove("status", "Done");
    });
    expect(keys(result.current.filtered)).toEqual([]);

    act(() => {
      result.current.clear("flags");
    });
    expect(keys(result.current.filtered)).toEqual(["A-1"]);

    act(() => {
      result.current.clear();
    });
    expect(result.current.active).toEqual([]);
    expect(result.current.filtered).toHaveLength(4);
  });

  it("leaves a chosen option out of effect while no row has it", () => {
    const { result, rerender } = renderHook(
      ({ rows }) => useFilters(rows, facets),
      { initialProps: { rows: issues } }
    );
    act(() => {
      result.current.apply({ assignee: ["Omar"] });
    });
    expect(keys(result.current.filtered)).toEqual(["A-2"]);

    // Omar's issue is gone after a refresh: the filter is no longer on.
    const without = issues.filter((issue) => issue.assignee !== "Omar");
    rerender({ rows: without });
    expect(result.current.active).toEqual([]);
    expect(result.current.filtered).toHaveLength(3);

    rerender({ rows: issues });
    expect(keys(result.current.filtered)).toEqual(["A-2"]);
  });

  it("does not offer a filter that would tell no rows apart", () => {
    const same = issues.map((issue) => ({ ...issue, status: "To Do" }));
    const { result } = renderHook(() => useFilters(same, facets));
    expect(result.current.group("status")).toBeNull();
    expect(result.current.groups.map((group) => group.key)).toEqual([
      "assignee",
      "flags",
    ]);
  });
});
