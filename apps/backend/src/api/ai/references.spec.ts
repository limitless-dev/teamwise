import { describe, expect, it } from "vitest";

import { referencesIn, type ReferenceBook } from "./references";

const book: ReferenceBook = new Map([
  ["ATLAS-14", { url: "https://jira.test/browse/ATLAS-14", title: "Short" }],
  ["ATLAS-142", { url: "https://jira.test/browse/ATLAS-142", title: "Long" }],
  [
    "atlas/backend!318",
    {
      url: "https://gitlab.test/atlas/backend/-/merge_requests/318",
      title: "Rotate credentials",
    },
  ],
]);

describe("referencesIn", () => {
  it("lists what the text names, in the order it names them", () => {
    const text =
      "- **atlas/backend!318** waits on you.\n- ATLAS-142 is blocked.";
    expect(referencesIn(text, book).map((found) => found.text)).toEqual([
      "atlas/backend!318",
      "ATLAS-142",
    ]);
  });

  it("does not find a key inside a longer one", () => {
    expect(referencesIn("Only ATLAS-142 is late.", book)).toEqual([
      {
        text: "ATLAS-142",
        url: "https://jira.test/browse/ATLAS-142",
        title: "Long",
      },
    ]);
    expect(referencesIn("See other/atlas/backend!3180.", book)).toEqual([]);
  });

  it("leaves out a name the model made up", () => {
    expect(referencesIn("ATLAS-999 does not exist.", book)).toEqual([]);
  });
});
