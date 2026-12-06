import { describe, expect, it } from "vitest";

import type { CodeKnowledge, ReviewedChange } from "../../collect/snapshots";
import { areaFinder } from "./areas";
import {
  areaKnowledge,
  fade,
  standingOf,
  suggestReviewer,
  type KnowledgeContext,
  type KnownPerson,
} from "./knowledge";

const NOW = Date.parse("2026-12-01T00:00:00Z");
const daysAgo = (days: number) =>
  new Date(NOW - days * 86_400_000).toISOString();

const member = (id: string, name: string): KnownPerson => ({
  id,
  memberId: id,
  name,
  standing: "member",
});
const NORA = member("nora", "Nora");
const OMAR = member("omar", "Omar");
const LINA = member("lina", "Lina");
const TARIQ: KnownPerson = {
  id: "tariq@x",
  memberId: null,
  name: "Tariq",
  standing: "left",
};

const context = (
  overrides: Partial<KnowledgeContext> = {}
): KnowledgeContext => ({
  areas: [
    { name: "billing", paths: ["src/billing"] },
    { name: "auth", paths: ["src/auth"] },
  ],
  byEmail: new Map([
    ["nora@x", NORA],
    ["omar@x", OMAR],
    ["tariq@x", TARIQ],
    [
      "bot@x",
      { id: "bot@x", memberId: null, name: "bot", standing: "ignored" },
    ],
  ]),
  byUsername: new Map([
    ["nora", NORA],
    ["omar", OMAR],
    ["lina", LINA],
  ]),
  ownerShare: 0.7,
  secondShare: 0.15,
  now: NOW,
  without: null,
  ...overrides,
});

const SIZES = [
  { path: "src/billing", files: 4, lines: 1000 },
  { path: "src/auth", files: 2, lines: 200 },
];

const knowledge = (overrides: Partial<CodeKnowledge> = {}): CodeKnowledge => ({
  read: 6,
  total: 6,
  authors: ["nora@x", "omar@x", "tariq@x", "bot@x", "stranger@x"],
  folders: [
    {
      path: "src/billing",
      lines: [
        [0, 300],
        [1, 250],
        [2, 400],
        [3, 50],
      ],
      touched: [
        [0, daysAgo(5)],
        [1, daysAgo(20)],
        [2, daysAgo(300)],
      ],
    },
    {
      path: "src/auth",
      lines: [[1, 200]],
      touched: [[1, daysAgo(40)]],
    },
  ],
  merged: [],
  open: [],
  ...overrides,
});

const byName = (areas: ReturnType<typeof areaKnowledge>) =>
  new Map(areas.map((area) => [area.name, area]));

describe("fade", () => {
  it("keeps Knowledge whole for a year, then halves it with each further year", () => {
    expect(fade(daysAgo(10), NOW)).toBe(1);
    expect(fade(daysAgo(365), NOW)).toBe(1);
    expect(fade(daysAgo(730), NOW)).toBeCloseTo(0.5);
    expect(fade(daysAgo(1095), NOW)).toBeCloseTo(0.25);
  });
});

describe("standingOf", () => {
  const judge = (held: Array<[number, boolean]>) =>
    standingOf(
      held.map(([knowledge, here], index) => ({
        id: String(index),
        knowledge,
        here,
      })),
      0.7,
      0.15
    );

  it("names a single owner only when nobody else here knows a meaningful part", () => {
    expect(
      judge([
        [90, true],
        [10, true],
      ])
    ).toMatchObject({
      standing: "single_owner",
      ownerId: "0",
    });
    expect(
      judge([
        [80, true],
        [20, true],
      ]).standing
    ).toBe("shared");
    expect(
      judge([
        [50, true],
        [50, true],
      ]).standing
    ).toBe("shared");
  });

  it("judges those still here among themselves, and says how much has gone", () => {
    // One person holds all that anyone still here knows.
    const result = judge([
      [40, true],
      [60, false],
    ]);
    expect(result).toMatchObject({ standing: "single_owner", ownerId: "0" });
    expect(result.gone).toBeCloseTo(0.6);
  });

  it("is orphaned when those still here know next to nothing of it", () => {
    expect(
      judge([
        [10, true],
        [90, false],
      ]).standing
    ).toBe("orphaned");
    expect(judge([[100, false]]).standing).toBe("orphaned");
    expect(judge([]).standing).toBe("unknown");
  });
});

describe("areaKnowledge", () => {
  it("shares an Area by the lines that still stand, leaving bots out", () => {
    const areas = byName(areaKnowledge(knowledge(), SIZES, context()));
    const billing = areas.get("billing")!;

    expect(billing.standing).toBe("shared");
    expect(billing.holders.map((holder) => holder.name)).toEqual([
      "Tariq",
      "Nora",
      "Omar",
    ]);
    // 400 of the 950 lines people wrote.
    expect(billing.holders[0]!.share).toBeCloseTo(400 / 950);
    expect(billing.gone).toBeCloseTo(400 / 950);
    expect(areas.get("auth")).toMatchObject({
      standing: "single_owner",
      owner: { id: "omar", name: "Omar" },
      gone: 0,
    });
  });

  it("counts someone nobody sorted as still here, under their address", () => {
    const areas = byName(
      areaKnowledge(
        knowledge({
          folders: [
            {
              path: "src/auth",
              lines: [
                [1, 100],
                [4, 100],
              ],
              touched: [],
            },
          ],
        }),
        SIZES,
        context()
      )
    );

    expect(areas.get("auth")!.standing).toBe("shared");
    expect(areas.get("auth")!.holders[1]).toMatchObject({
      id: "stranger@x",
      standing: "unsorted",
    });
  });

  it("lets what someone knew fade once they have been away for a year", () => {
    const areas = byName(
      areaKnowledge(
        knowledge({
          folders: [
            {
              path: "src/auth",
              lines: [
                [0, 100],
                [1, 100],
              ],
              touched: [
                [0, daysAgo(10)],
                // Three years: two beyond the first, so a quarter of it is left.
                [1, daysAgo(1095)],
              ],
            },
          ],
        }),
        SIZES,
        context()
      )
    );

    const [first, second] = areas.get("auth")!.holders;
    expect(first!.name).toBe("Nora");
    expect(second!.share).toBeCloseTo(25 / 125);
  });

  it("counts a review toward Knowledge, but not of one's own change", () => {
    const merged: ReviewedChange = {
      iid: 9,
      reference: "a/b!9",
      title: "Change auth",
      url: "u",
      author: "omar",
      reviewers: ["nora", "omar", "someone-else"],
      mergedAt: daysAgo(30),
      draft: false,
      folders: [["src/auth", 120]],
    };
    const before = byName(areaKnowledge(knowledge(), SIZES, context()));
    const after = byName(
      areaKnowledge(knowledge({ merged: [merged] }), SIZES, context())
    );

    expect(before.get("auth")!.standing).toBe("single_owner");
    const auth = after.get("auth")!;
    // 60 of 260: Nora now knows enough for the Area to be shared.
    expect(auth.standing).toBe("shared");
    expect(auth.holders[1]).toMatchObject({
      name: "Nora",
      lines: 0,
      reviews: 1,
    });
    expect(auth.holders[1]!.share).toBeCloseTo(60 / 260);
    expect(auth.holders[0]).toMatchObject({ name: "Omar", reviews: 0 });

    // A review from before the last year teaches nothing now.
    const old = byName(
      areaKnowledge(
        knowledge({ merged: [{ ...merged, mergedAt: daysAgo(500) }] }),
        SIZES,
        context()
      )
    );
    expect(old.get("auth")!.standing).toBe("single_owner");
  });

  it("answers what if a Member left, beside how things stand now", () => {
    const areas = byName(
      areaKnowledge(knowledge(), SIZES, context({ without: "omar" }))
    );

    expect(areas.get("auth")).toMatchObject({
      standing: "orphaned",
      before: "single_owner",
      owner: null,
      gone: 1,
    });
    // Billing is left with Nora alone among those still here.
    expect(areas.get("billing")).toMatchObject({
      standing: "single_owner",
      before: "shared",
      owner: { name: "Nora" },
    });
  });
});

describe("suggestReviewer", () => {
  const areas = areaKnowledge(knowledge(), SIZES, context());
  const areaOf = areaFinder(context().areas);
  const ofFolder = (folder: string) => areaOf(`${folder}/.`);
  const candidates = [
    { memberId: "nora", name: "Nora", gitlabUsername: "nora" },
    { memberId: "omar", name: "Omar", gitlabUsername: "omar" },
    { memberId: "lina", name: "Lina", gitlabUsername: "lina" },
  ];
  const change = (overrides: Partial<ReviewedChange>): ReviewedChange => ({
    iid: 1,
    reference: "a/b!1",
    title: "Audit log",
    url: "u",
    author: "lina",
    reviewers: ["omar"],
    mergedAt: null,
    draft: false,
    folders: [["src/auth", 30]],
    ...overrides,
  });

  it("suggests a second person when only the owner reviews a single-owner Area", () => {
    const suggestion = suggestReviewer(
      change({}),
      areas,
      ofFolder,
      candidates,
      new Map([["nora", 0]])
    );

    expect(suggestion).toMatchObject({
      area: { name: "auth" },
      suggested: { name: "Nora" },
    });
    expect(suggestion!.reason).toContain("second person to know auth");
  });

  it("prefers whoever has fewer reviews waiting, and never the author", () => {
    const busy = new Map([
      ["nora", 3],
      ["lina", 1],
    ]);
    expect(
      suggestReviewer(
        change({ author: "omar", reviewers: [] }),
        areas,
        ofFolder,
        candidates,
        busy
      )!.suggested.name
    ).toBe("Lina");
    expect(
      suggestReviewer(change({}), areas, ofFolder, candidates, busy)!.suggested
        .name
    ).toBe("Nora");
  });

  it("says nothing of a draft", () => {
    expect(
      suggestReviewer(
        change({ draft: true }),
        areas,
        ofFolder,
        candidates,
        new Map()
      )
    ).toBeNull();
  });

  it("says nothing when someone else already reviews, or the Area is shared", () => {
    expect(
      suggestReviewer(
        change({ reviewers: ["omar", "nora"] }),
        areas,
        ofFolder,
        candidates,
        new Map()
      )
    ).toBeNull();
    expect(
      suggestReviewer(
        change({ folders: [["src/billing", 30]] }),
        areas,
        ofFolder,
        candidates,
        new Map()
      )
    ).toBeNull();
  });
});
