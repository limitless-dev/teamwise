import { describe, expect, it } from "vitest";

import type { RepositoryDirectory } from "@teamwise/contracts";

import {
  groupByCategory,
  repositoryLookup,
  shownReference,
} from "./repositories";

const id = (digit: string) => `00000000-0000-4000-8000-00000000000${digit}`;
const FRONTEND = { id: id("a"), name: "Frontend", startsWithout: [] };
const BACKEND = { id: id("b"), name: "Backend", startsWithout: [] };
const LIBRARY = { id: id("c"), name: "Library", startsWithout: [] };

const listed = (
  digit: string,
  gitlabPath: string,
  title: string | null,
  categoryIds: Array<string> = []
): RepositoryDirectory["repositories"][number] => ({
  repositoryId: id(digit),
  projectId: id("9"),
  projectName: "Atlas",
  name: title ?? gitlabPath.split("/").at(-1)!,
  titled: title !== null,
  gitlabPath,
  categoryIds,
  excluded: [],
});

const lookup = repositoryLookup({
  categories: [FRONTEND, BACKEND, LIBRARY],
  repositories: [
    listed("1", "atlas/backend", "Atlas API", [BACKEND.id, LIBRARY.id]),
    listed("2", "atlas/web-portal", null, [FRONTEND.id]),
    listed("3", "atlas/web-admin", null),
    listed("4", "atlas/sdk", "SDK", [LIBRARY.id]),
  ],
});
const rows = ["1", "2", "3", "4"].map((digit) => ({ repositoryId: id(digit) }));

describe("groupByCategory", () => {
  it("puts each Repository once, under the first Category it carries, in the order of the list", () => {
    const groups = groupByCategory(rows, lookup)!;

    expect(
      groups.map((group) => [
        group.category?.name ?? null,
        group.repositories.map((row) => row.repositoryId),
      ])
    ).toEqual([
      ["Frontend", [id("2")]],
      // Backend and Library: under Backend, which comes first in the list.
      ["Backend", [id("1")]],
      ["Library", [id("4")]],
      // Those that carry none come last.
      [null, [id("3")]],
    ]);
  });

  it("has nothing to lay out by when no Repository carries a Category", () => {
    expect(groupByCategory([{ repositoryId: id("3") }], lookup)).toBeNull();
  });
});

describe("shownReference", () => {
  it("words a Merge Request by its Repository's Title", () => {
    expect(shownReference("atlas/backend!318", lookup)).toBe("Atlas API !318");
    expect(shownReference("Atlas/Backend!7", lookup)).toBe("Atlas API !7");
  });

  it("leaves GitLab's own reference where the lead gave no Title", () => {
    expect(shownReference("atlas/web-portal!12", lookup)).toBe(
      "atlas/web-portal!12"
    );
    expect(shownReference("somewhere/else!3", lookup)).toBe("somewhere/else!3");
  });

  it("leaves alone what is not a Merge Request reference", () => {
    expect(shownReference("ATLAS-143", lookup)).toBe("ATLAS-143");
    expect(shownReference("atlas/backend", lookup)).toBe("atlas/backend");
    expect(shownReference("atlas/backend!soon", lookup)).toBe(
      "atlas/backend!soon"
    );
  });

  it("does not guess when one GitLab path goes by two names", () => {
    const twice = repositoryLookup({
      categories: [],
      repositories: [
        listed("1", "atlas/backend", "Atlas API"),
        listed("2", "atlas/backend", "Billing API"),
      ],
    });

    expect(shownReference("atlas/backend!318", twice)).toBe(
      "atlas/backend!318"
    );
  });
});
