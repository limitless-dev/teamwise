import { describe, expect, it } from "vitest";

import type { AreaKnowledge, KnowledgeView } from "@teamwise/contracts";

import { standingText, summarise } from "./knowledge-helpers";

const area = (overrides: Partial<AreaKnowledge>): AreaKnowledge => ({
  name: "billing",
  files: 3,
  lines: 100,
  standing: "shared",
  before: null,
  owner: null,
  gone: 0,
  holders: [],
  ...overrides,
});

describe("standingText", () => {
  it("says what the Knowledge of an Area comes to", () => {
    expect(standingText(area({ standing: "orphaned", gone: 1 }))).toBe(
      "Everyone who knew it has left."
    );
    expect(standingText(area({ standing: "orphaned", gone: 0.9 }))).toBe(
      "90% of what was known of it was held by people who have left."
    );
    expect(
      standingText(
        area({ standing: "single_owner", owner: { id: "o", name: "Omar" } })
      )
    ).toBe("Omar holds almost all that anyone here knows of it.");
    expect(standingText(area({ gone: 0.4 }))).toContain("40% of it went");
  });
});

describe("summarise", () => {
  it("counts Areas by standing, and those a what-if leaves worse off", () => {
    const view = {
      projects: [
        {
          repositories: [
            {
              areas: [
                area({ standing: "orphaned", before: "single_owner" }),
                area({ standing: "single_owner", before: "shared" }),
                area({ standing: "shared", before: "shared" }),
                area({ standing: "single_owner", before: "single_owner" }),
              ],
            },
          ],
        },
      ],
    } as unknown as KnowledgeView;

    expect(summarise(view)).toEqual({
      areas: 4,
      orphaned: 1,
      single: 2,
      shared: 1,
      worse: 2,
    });
  });
});
