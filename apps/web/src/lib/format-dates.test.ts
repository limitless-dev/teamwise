import { describe, expect, it } from "vitest";

import {
  dayKey,
  daysUntil,
  formatDate,
  formatPercent,
  relativeDay,
} from "./format";

// Noon local time, so the tests mean the same day in any time zone.
const now = new Date(2026, 11, 3, 12, 0, 0);

describe("plain days", () => {
  it("takes a YYYY-MM-DD value as that calendar day here, not as midnight in Greenwich", () => {
    expect(dayKey("2026-12-07")).toBe("2026-12-07");
    expect(formatDate("2026-12-07")).toBe("7 Dec 2026");
  });

  it("counts whole days to a plain day", () => {
    expect(daysUntil("2026-12-03", now)).toBe(0);
    expect(daysUntil("2026-12-07", now)).toBe(4);
    expect(daysUntil("2026-11-30", now)).toBe(-3);
  });
});

describe("instants", () => {
  it("counts by calendar day, so late tonight is still today", () => {
    const tonight = new Date(2026, 11, 3, 23, 30).toISOString();
    const earlyTomorrow = new Date(2026, 11, 4, 0, 30).toISOString();

    expect(daysUntil(tonight, now)).toBe(0);
    expect(daysUntil(earlyTomorrow, now)).toBe(1);
  });
});

describe("relativeDay", () => {
  it("reads naturally on both sides of today", () => {
    expect(relativeDay("2026-12-03", now)).toBe("today");
    expect(relativeDay("2026-12-04", now)).toBe("tomorrow");
    expect(relativeDay("2026-12-01", now)).toBe("2 days ago");
    expect(relativeDay("2026-12-10", now)).toBe("in 7 days");
  });
});

describe("formatPercent", () => {
  it("keeps one decimal at most", () => {
    expect(formatPercent(84.24)).toBe("84.2%");
    expect(formatPercent(63)).toBe("63%");
  });
});
