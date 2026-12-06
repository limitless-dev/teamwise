import {
  ArrowDownToLineIcon,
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

/**
 * The colour family of a kind, so the eye can pick one thread out of a busy
 * day: shipping is the brand green, code moving between branches is blue,
 * the plan (sprints, Jira versions) is lavender, and issue traffic is grey.
 */
export type KindTone = "primary" | "info" | "tertiary" | "neutral";

/** The icon's disc on the timeline. */
export const TONE_DISC: Record<KindTone | "warning", string> = {
  primary: "bg-primary-subtle text-chip-primary-foreground",
  info: "bg-info-subtle text-info",
  tertiary: "bg-tertiary-subtle text-tertiary",
  neutral: "bg-secondary text-paragraph",
  warning: "bg-warning-subtle text-warning",
};
/** How each kind of timeline event is named and drawn, in filter order. */
export const KIND_META: Record<
  TimelineEventKind,
  {
    label: string;
    filterLabel: string;
    icon: typeof TagIcon;
    tone: KindTone;
    /** Said after the subject where the subject alone does not say what happened. */
    verb?: string;
  }
> = {
  release: {
    label: "Release",
    filterLabel: "Releases",
    icon: TagIcon,
    tone: "primary",
  },
  deployment: {
    label: "Deployment",
    filterLabel: "Deployments",
    icon: GitMergeIcon,
    tone: "info",
  },
  merge_down: {
    label: "Merge down",
    filterLabel: "Merges down",
    icon: ArrowDownToLineIcon,
    tone: "info",
  },
  sprint_start: {
    label: "Sprint",
    filterLabel: "Sprint starts",
    icon: PlayIcon,
    tone: "tertiary",
    verb: "starts",
  },
  sprint_end: {
    label: "Sprint",
    filterLabel: "Sprint ends",
    icon: FlagIcon,
    tone: "tertiary",
    verb: "ends",
  },
  version_due: {
    label: "Jira version date",
    filterLabel: "Jira version dates",
    icon: MilestoneIcon,
    tone: "tertiary",
  },
  issue_due: {
    label: "Issue due",
    filterLabel: "Issues due",
    icon: CalendarClockIcon,
    tone: "neutral",
  },
  issue_moved: {
    label: "Status change",
    filterLabel: "Status changes",
    icon: ArrowRightLeftIcon,
    tone: "neutral",
  },
  merged: {
    label: "Merged",
    filterLabel: "Merges",
    icon: GitPullRequestIcon,
    tone: "info",
  },
};

export const KINDS = Object.keys(KIND_META) as Array<TimelineEventKind>;

/** A due date that has passed with the work not done, as the API marks it. */
export const isOverdue = (event: TimelineEvent) => event.overdue;

export type DayGroup = { day: string; events: Array<TimelineEvent> };

const isWholeDay = (at: string) => /^\d{4}-\d{2}-\d{2}$/.test(at);

const clock = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
});

/** "14:05" for an event that happened at a moment; null for a dated one. */
export const timeOfDay = (at: string) =>
  isWholeDay(at) ? null : clock.format(new Date(at));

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
