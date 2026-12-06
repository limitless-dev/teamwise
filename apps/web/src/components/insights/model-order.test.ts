import { describe, expect, it } from "vitest";

import { readDebtOrder } from "./model-order";

const PATHS = ["src/a.ts", "src/b.ts", "src/c.ts"];

describe("readDebtOrder", () => {
  it("places each file where the model put it, with its reason and next step", () => {
    const reading = readDebtOrder(
      {
        content: [
          "The debt sits in billing.",
          "",
          "- **src/b.ts:** changes weekly and needed two Fixes.",
          "  - Next step: split the parser out.",
          "- **`src/a.ts`** holds many notes.",
        ].join("\n"),
      },
      PATHS
    )!;

    expect(reading.verdict).toBe("The debt sits in billing.");
    expect(reading.places.get("src/b.ts")).toEqual({
      rank: 1,
      reason: "changes weekly and needed two Fixes.",
      nextStep: "split the parser out.",
    });
    expect(reading.places.get("src/a.ts")).toMatchObject({
      rank: 2,
      nextStep: null,
    });
    expect(reading.places.has("src/c.ts")).toBe(false);
  });

  it("leaves out a file the model made up, and one it named twice", () => {
    const reading = readDebtOrder(
      {
        content: [
          "Opening.",
          "- **src/invented.ts:** no such file.",
          "- **src/a.ts:** first mention.",
          "- **src/a.ts:** again.",
          "- **src/c.ts:** last.",
        ].join("\n"),
      },
      PATHS
    )!;

    expect([...reading.places.keys()]).toEqual(["src/a.ts", "src/c.ts"]);
    expect(reading.places.get("src/c.ts")!.rank).toBe(2);
    expect(reading.places.get("src/a.ts")!.reason).toBe("first mention.");
  });

  it("is null for no note, or text in some other shape", () => {
    expect(readDebtOrder(null, PATHS)).toBeNull();
    expect(
      readDebtOrder({ content: "## Heading\n\nSome prose." }, PATHS)
    ).toBeNull();
    expect(
      readDebtOrder({ content: "Opening.\n- **src/zzz.ts:** unknown" }, PATHS)
    ).toBeNull();
  });
});
