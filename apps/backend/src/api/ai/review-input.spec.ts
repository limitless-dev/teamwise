import { describe, expect, it } from "vitest";

import { cutAtHunks, fitDiffs, type ChangedFile } from "./review-input";

const hunk = (at: number, lines: number) =>
  `@@ -${at},1 +${at},${lines} @@\n${"+changed line\n".repeat(lines)}`;
const file = (path: string, diff: string): ChangedFile => ({
  path,
  diff,
  state: "changed",
});

describe("cutAtHunks", () => {
  it("stops at the end of a hunk, never inside one", () => {
    const diff = hunk(1, 10) + hunk(40, 10) + hunk(90, 10);
    const cut = cutAtHunks(diff, hunk(1, 10).length + 30);
    expect(cut).toMatchObject({ text: hunk(1, 10), hunksShown: 1, hunks: 3 });
  });

  it("cuts a single long hunk at the end of a line", () => {
    const cut = cutAtHunks(hunk(1, 100), 200);
    expect(cut.text.length).toBeLessThanOrEqual(200);
    expect(cut.text.endsWith("\n")).toBe(true);
  });
});

describe("fitDiffs", () => {
  it("shows everything when it fits", () => {
    const files = [file("a.ts", hunk(1, 5)), file("b.ts", hunk(1, 5))];
    const fitted = fitDiffs(files, 10_000);
    expect(fitted).toMatchObject({ left: [], whole: true });
    expect(fitted.shown.join("\n")).toContain(files[1]!.diff);
  });

  it("does not let one long file crowd the short ones out", () => {
    const short = file("short.ts", hunk(1, 5));
    const long = file("long.ts", hunk(1, 20) + hunk(60, 400));
    const fitted = fitDiffs([long, short], 1_000);
    expect(fitted.whole).toBe(false);
    expect(fitted.shown[0]).toContain("1 of 2 hunks shown");
    expect(fitted.shown[1]).toContain(short.diff);
  });

  it("fits lockfiles and the like last", () => {
    const lock = file("pnpm-lock.yaml", hunk(1, 300));
    const source = file("src/app.ts", hunk(1, 30));
    const fitted = fitDiffs([lock, source], source.diff.length + 20);
    expect(fitted.left).toEqual(["pnpm-lock.yaml"]);
    expect(fitted.shown.join("\n")).toContain(source.diff);
  });
});
