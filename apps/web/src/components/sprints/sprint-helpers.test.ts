import { describe, expect, it } from "vitest";

import { sprintPace } from "./sprint-helpers";

const sprint = {
  startDate: "2026-11-24T09:00:00.000Z",
  endDate: "2026-12-08T09:00:00.000Z",
  issueTally: { todo: 2, inProgress: 4, done: 1 },
  pointTally: { todo: 7, inProgress: 21, done: 3 },
};
const on = (day: string) => new Date(`${day}T12:00:00`);

describe("sprintPace", () => {
  it("sets the work done beside the days gone", () => {
    expect(sprintPace(sprint, on("2026-12-03"))).toEqual({
      done: 3,
      total: 31,
      unit: "point",
      daysGone: 9,
      days: 14,
    });
  });

  it("counts issues for a sprint without story points", () => {
    expect(
      sprintPace({ ...sprint, pointTally: null }, on("2026-12-03"))
    ).toMatchObject({ done: 1, total: 7, unit: "issue" });
  });

  it("stays inside the sprint's dates before it starts and after it ends", () => {
    expect(sprintPace(sprint, on("2026-11-20"))?.daysGone).toBe(0);
    expect(sprintPace(sprint, on("2026-12-20"))?.daysGone).toBe(14);
  });

  it("has nothing to say without both dates or without work", () => {
    expect(sprintPace({ ...sprint, startDate: null })).toBeNull();
    expect(
      sprintPace({
        ...sprint,
        pointTally: null,
        issueTally: { todo: 0, inProgress: 0, done: 0 },
      })
    ).toBeNull();
  });
});
