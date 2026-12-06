import { describe, expect, it } from "vitest";

import {
  formatAge,
  formatDuration,
  formatSeconds,
  hostOf,
  plural,
  timeAgo,
} from "./format";

describe("timeAgo", () => {
  const now = new Date("2026-12-02T12:00:00Z");

  it.each([
    ["2026-12-02T11:59:40Z", "just now"],
    ["2026-12-02T11:49:00Z", "11 minutes ago"],
    ["2026-12-02T09:00:00Z", "3 hours ago"],
    ["2026-12-01T12:00:00Z", "yesterday"],
    ["2026-11-20T12:00:00Z", "12 days ago"],
  ])("%s reads as %s", (iso, expected) => {
    expect(timeAgo(iso, now)).toBe(expected);
  });
});

describe("formatAge", () => {
  const now = new Date("2026-12-02T12:00:00Z");

  it.each([
    ["2026-12-02T11:20:00Z", "under an hour"],
    ["2026-12-02T07:10:00Z", "4 hours"],
    ["2026-12-01T11:00:00Z", "1 day"],
    ["2026-11-23T12:00:00Z", "9 days"],
  ])("since %s is %s", (iso, expected) => {
    expect(formatAge(iso, now)).toBe(expected);
  });

  it("measures up to a given end", () => {
    expect(formatAge("2026-11-28T09:00:00Z", "2026-11-30T10:00:00Z")).toBe(
      "2 days"
    );
  });
});

describe("formatSeconds", () => {
  it.each([
    [60, "1 min"],
    [90, "1 min 30 s"],
    [600, "10 min"],
    [3600, "1 h"],
    [5400, "1 h 30 min"],
    [0, ""],
    [Number.NaN, ""],
  ])("%d reads as %j", (seconds, expected) => {
    expect(formatSeconds(seconds)).toBe(expected);
  });
});

it("formats durations, hosts and plurals", () => {
  expect(formatDuration(69)).toBe("69 ms");
  expect(formatDuration(2340)).toBe("2.3 s");
  expect(hostOf("https://gitlab.example.com/group")).toBe("gitlab.example.com");
  expect(hostOf(null)).toBeNull();
  expect(plural(1, "Repository", "Repositories")).toBe("1 Repository");
  expect(plural(2, "Repository", "Repositories")).toBe("2 Repositories");
  expect(plural(0, "Team")).toBe("0 Teams");
});
