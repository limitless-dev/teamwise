import { describe, expect, it } from "vitest";

import type { Category, ListedRepository } from "@teamwise/contracts";

import { applyPreview } from "./category-helpers";

const INFRASTRUCTURE: Category = {
  id: "00000000-0000-4000-8000-00000000000c",
  name: "Infrastructure",
  startsWithout: ["tests", "vulnerabilities"],
};

const repository = (
  name: string,
  over: Partial<ListedRepository> = {}
): ListedRepository => ({
  repositoryId: `00000000-0000-4000-8000-${name.padStart(12, "0")}`,
  projectId: "00000000-0000-4000-8000-0000000000aa",
  projectName: "Atlas",
  name,
  titled: false,
  gitlabPath: `atlas/${name}`,
  categoryIds: [INFRASTRUCTURE.id],
  excluded: [],
  ...over,
});

describe("applyPreview", () => {
  it("says, for each Repository of the Category, what would be switched off", () => {
    const preview = applyPreview(INFRASTRUCTURE, [
      repository("1"),
      repository("2", { excluded: ["tests"] }),
      repository("3", { excluded: ["vulnerabilities", "tests", "releases"] }),
      repository("4", { categoryIds: [] }),
    ]);

    expect(
      preview.map(({ repository: { name }, switchedOff }) => [
        name,
        switchedOff,
      ])
    ).toEqual([
      ["1", ["Unit tests", "Vulnerabilities"]],
      ["2", ["Vulnerabilities"]],
      // Already without both: listed, with nothing to change.
      ["3", []],
    ]);
  });
});
