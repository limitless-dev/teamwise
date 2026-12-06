import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import type { TimelineEvent } from "@teamwise/contracts";

import { dayKey } from "@/lib/format";

import { splitTimeline } from "./kind-meta";
import { TimelineRail } from "./timeline-rail";

const DAY_MS = 86_400_000;

/** Noon, the given number of days from today: a moment well inside that day. */
function noon(daysFromToday: number): string {
  const at = new Date();
  at.setHours(12, 0, 0, 0);
  return new Date(at.getTime() + daysFromToday * DAY_MS).toISOString();
}

/** One status change on the day the given number of days from today. */
function event(daysFromToday: number, index: number): TimelineEvent {
  const key = `ATLAS-${daysFromToday}-${index}`;
  return {
    key,
    kind: "issue_moved",
    at: noon(daysFromToday),
    title: `${key} moved to Done`,
    detail: null,
    subject: key,
    summary: null,
    from: "In Review",
    to: "Done",
    statusCategory: "done",
    person: null,
    note: null,
    projectName: "Atlas",
    repositoryId: null,
    url: null,
    overdue: false,
  };
}

/** Five events on each day of the range, which excludes today. */
function days(from: number, to: number): Array<TimelineEvent> {
  const events: Array<TimelineEvent> = [];
  for (let day = from; day <= to; day += 1) {
    if (day === 0) continue;
    for (let index = 0; index < 5; index += 1) events.push(event(day, index));
  }
  return events;
}

function renderRail(events: Array<TimelineEvent>) {
  const { ahead, behind } = splitTimeline(events);
  render(
    <TimelineRail
      ahead={ahead}
      behind={behind}
      filtered={false}
      showProject={false}
    />
  );
}

const subjects = () =>
  screen.getAllByText(/^ATLAS-/).map((node) => node.textContent);

describe("TimelineRail", () => {
  it("draws only the days nearest today on each side", () => {
    renderRail(days(-10, 10));

    // Twenty events a side: four days of five, out of ten.
    expect(subjects()).toHaveLength(40);
    expect(screen.getByText("4 of 10 days ahead shown")).toBeTruthy();
    expect(screen.getByText("4 of 10 days behind shown")).toBeTruthy();
    expect(screen.getAllByText("50 events")).toHaveLength(2);
    expect(subjects()).toContain("ATLAS--4-0");
    expect(subjects()).not.toContain("ATLAS--5-0");
    expect(subjects()).toContain("ATLAS-4-0");
    expect(subjects()).not.toContain("ATLAS-5-0");
  });

  it("shows earlier days a stretch at a time and takes the reader to them", async () => {
    const user = userEvent.setup();
    renderRail(days(-10, -1));

    await user.click(screen.getByRole("button", { name: "Show earlier days" }));
    expect(screen.getByText("8 of 10 days behind shown")).toBeTruthy();
    expect(subjects()).toContain("ATLAS--8-4");
    // The first day brought in is where the button was.
    const fifthDayBack = dayKey(noon(-5));
    expect(document.activeElement?.id).toBe(`timeline-day-${fifthDayBack}`);

    await user.click(screen.getByRole("button", { name: "Show earlier days" }));
    expect(subjects()).toHaveLength(50);
    expect(
      screen.queryByRole("button", { name: "Show earlier days" })
    ).toBeNull();
  });

  it("shows later days above the ones already there", async () => {
    const user = userEvent.setup();
    renderRail(days(1, 6));

    await user.click(screen.getByRole("button", { name: "Show later days" }));
    expect(
      screen.queryByRole("button", { name: "Show later days" })
    ).toBeNull();
    // Furthest first: time runs up the page.
    expect(subjects()[0]).toBe("ATLAS-6-0");
    const furthest = dayKey(noon(6));
    const focused = document.activeElement as HTMLElement;
    expect(focused.id).toBe(`timeline-day-${furthest}`);
    expect(within(focused).getAllByText(/^ATLAS-6-/)).toHaveLength(5);
  });

  it("has no button while a side fits in one stretch", () => {
    renderRail(days(-2, 2));
    expect(screen.queryByRole("button")).toBeNull();
  });
});
