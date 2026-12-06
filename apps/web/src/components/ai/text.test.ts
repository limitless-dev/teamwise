import { describe, expect, it } from "vitest";

import type { AiReference } from "@teamwise/contracts";

import { opening, referenceSplitter } from "./text";

const short: AiReference = {
  text: "ATLAS-14",
  url: "https://jira.test/browse/ATLAS-14",
  title: "Short",
};
const long: AiReference = {
  text: "ATLAS-142",
  url: "https://jira.test/browse/ATLAS-142",
  title: "Long",
};
const mergeRequest: AiReference = {
  text: "atlas/backend!318",
  url: "https://gitlab.test/atlas/backend/-/merge_requests/318",
  title: null,
};

describe("referenceSplitter", () => {
  it("cuts the text at each reference it names", () => {
    const split = referenceSplitter([short, long, mergeRequest]);
    expect(split("Approve atlas/backend!318, then ATLAS-142.")).toEqual([
      "Approve ",
      mergeRequest,
      ", then ",
      long,
      ".",
    ]);
  });

  it("does not find a key inside a longer one", () => {
    expect(referenceSplitter([short])("ATLAS-142 and ATLAS-14")).toEqual([
      "ATLAS-142 and ",
      short,
    ]);
    expect(referenceSplitter([short, long])("ATLAS-142")).toEqual([long]);
  });

  it("leaves text alone when nothing is known", () => {
    expect(referenceSplitter([])("ATLAS-142 is late")).toEqual([
      "ATLAS-142 is late",
    ]);
  });
});

describe("opening", () => {
  it("is the first line that says something, without its Markdown", () => {
    expect(opening("\n\n**ATLAS-142** is `blocked`.\n\n## Needs you")).toBe(
      "ATLAS-142 is blocked."
    );
    expect(opening("## Needs you\n- one")).toBe("Needs you");
    expect(opening("- first thing")).toBe("first thing");
    expect(opening("")).toBe("");
  });
});
