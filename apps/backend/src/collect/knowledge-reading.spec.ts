import { describe, expect, it } from "vitest";

import { changedLines, readBlame } from "./knowledge-reading";

const A = "a".repeat(40);
const B = "b".repeat(40);

describe("readBlame", () => {
  it("counts the lines each Author wrote, naming an Author once per commit", () => {
    const lines = readBlame(
      [
        `${A} 1 1 2`,
        "author Nora",
        "author-mail <Nora.Dev@Example.invalid>",
        "summary First",
        "\tline one",
        `${A} 2 2`,
        "\tline two",
        `${B} 7 3 1`,
        "author Omar",
        "author-mail <omar.dev@example.invalid>",
        "\tline three",
        `${A} 3 4 1`,
        "\tline four",
      ].join("\n")
    );

    expect(lines).toEqual({
      "nora.dev@example.invalid": 3,
      "omar.dev@example.invalid": 1,
    });
  });

  it("is not misled by a line of code that looks like a header", () => {
    const lines = readBlame(
      [
        `${A} 1 1 1`,
        "author-mail <nora.dev@example.invalid>",
        `\t${B} 1 1 1`,
        "\tauthor-mail <someone@else.invalid>",
      ].join("\n")
    );

    expect(lines).toEqual({ "nora.dev@example.invalid": 1 });
  });
});

describe("changedLines", () => {
  it("counts added and removed lines, not the file headers", () => {
    expect(
      changedLines(
        "--- a/x\n+++ b/x\n@@ -1,2 +1,3 @@\n context\n-old\n+new\n+more"
      )
    ).toBe(3);
  });

  it("counts a change whose diff was left out as one line", () => {
    expect(changedLines(null)).toBe(1);
    expect(changedLines("")).toBe(1);
  });
});
