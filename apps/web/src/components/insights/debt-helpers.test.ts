import { describe, expect, it } from "vitest";

import { peopleText } from "./debt-helpers";

describe("peopleText", () => {
  it("says who is left of those who changed a file", () => {
    expect(peopleText({ total: 0, left: 0, unsorted: 0 })).toBe(
      "Nobody in this time"
    );
    expect(peopleText({ total: 4, left: 0, unsorted: 0 })).toBe("4 people");
    expect(peopleText({ total: 4, left: 1, unsorted: 2 })).toBe(
      "4 people, 1 left, 2 not sorted"
    );
    expect(peopleText({ total: 1, left: 1, unsorted: 0 })).toBe(
      "1 person, who has left"
    );
    expect(peopleText({ total: 2, left: 2, unsorted: 0 })).toBe(
      "2 people, all have left"
    );
  });
});
