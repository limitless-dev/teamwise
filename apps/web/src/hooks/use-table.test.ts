import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { pageItems } from "@teamwise/ui";

import { byMaybe, byText, usePages, useSort } from "./use-table";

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
