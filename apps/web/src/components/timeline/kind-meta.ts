import {
  ArrowRightLeftIcon,
  CalendarClockIcon,
  FlagIcon,
  GitMergeIcon,
  GitPullRequestIcon,
  MilestoneIcon,
  PlayIcon,
  TagIcon,
} from "lucide-react";

import type { TimelineEvent, TimelineEventKind } from "@teamwise/contracts";

import { dayKey, daysUntil } from "@/lib/format";

/** How each kind of timeline event is named and drawn, in filter order. */
export const KIND_META: Record<
  TimelineEventKind,
  { label: string; filterLabel: string; icon: typeof TagIcon }
> = {
  release: { label: "Release", filterLabel: "Releases", icon: TagIcon },
  promotion: {
    label: "Promotion",
    filterLabel: "Promotions",
    icon: GitMergeIcon,
  },
  sprint_start: {
    label: "Sprint start",
    filterLabel: "Sprint starts",
    icon: PlayIcon,
  },
  sprint_end: {
    label: "Sprint end",
    filterLabel: "Sprint ends",
    icon: FlagIcon,
  },
  version_due: {
    label: "Jira version date",
    filterLabel: "Jira version dates",
    icon: MilestoneIcon,
  },
  issue_due: {
    label: "Issue due",
    filterLabel: "Issues due",
    icon: CalendarClockIcon,
  },
  issue_moved: {
    label: "Status change",
    filterLabel: "Status changes",
    icon: ArrowRightLeftIcon,
  },
  merged: {
    label: "Merged",
    filterLabel: "Merges",
    icon: GitPullRequestIcon,
  },
};

export const KINDS = Object.keys(KIND_META) as Array<TimelineEventKind>;

/** A due date that has passed with the work not done, as the API marks it. */
export const isOverdue = (event: TimelineEvent) => event.overdue;

export type DayGroup = { day: string; events: Array<TimelineEvent> };

const isWholeDay = (at: string) => /^\d{4}-\d{2}-\d{2}$/.test(at);

/** Oldest first; on one day, whole-day events come before timed ones. */
function byTime(a: TimelineEvent, b: TimelineEvent): number {
  const days = dayKey(a.at).localeCompare(dayKey(b.at));
  if (days !== 0) return days;
  const whole = Number(isWholeDay(b.at)) - Number(isWholeDay(a.at));
  if (whole !== 0) return whole;
  return isWholeDay(a.at) ? 0 : Date.parse(a.at) - Date.parse(b.at);
}

function groupByDay(events: Array<TimelineEvent>): Array<DayGroup> {
  const groups: Array<DayGroup> = [];
  for (const event of events) {
    const day = dayKey(event.at);
    const last = groups.at(-1);
    if (last?.day === day) last.events.push(event);
    else groups.push({ day, events: [event] });
  }
  return groups;
}

/**
 * Splits events at today: "ahead" is today and later with the soonest day
 * first, "behind" is everything before today with the most recent day first.
 */
export function splitTimeline(
  events: Array<TimelineEvent>,
  now: Date = new Date()
): { ahead: Array<DayGroup>; behind: Array<DayGroup> } {
  const sorted = [...events].sort(byTime);
  return {
    ahead: groupByDay(sorted.filter((event) => daysUntil(event.at, now) >= 0)),
    behind: groupByDay(
      sorted.filter((event) => daysUntil(event.at, now) < 0).reverse()
    ),
  };
}
