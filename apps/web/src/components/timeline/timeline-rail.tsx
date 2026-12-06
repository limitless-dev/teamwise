import type { ReactNode } from "react";
import { ArrowRightIcon } from "lucide-react";
import { flushSync } from "react-dom";

import type { StatusCategory, TimelineEvent } from "@teamwise/contracts";
import {
  Badge,
  Button,
  cn,
  StatusTag,
  type StatusTagProps,
} from "@teamwise/ui";

import {
  dayKey,
  daysUntil,
  formatWeekday,
  plural,
  relativeDay,
} from "@/lib/format";
import { useReveal, type Revealed } from "@/hooks/use-table";
import { useWhenNear } from "@/hooks/use-when-near";
import { ExternalLink } from "@/components/dashboard/markers";

import {
  isOverdue,
  KIND_META,
  timeOfDay,
  TONE_DISC,
  type DayGroup,
} from "./kind-meta";

const CATEGORY_TONE: Record<
  StatusCategory,
  NonNullable<StatusTagProps["tone"]>
> = { todo: "neutral", in_progress: "info", done: "success" };

/** Where a row sits against today: it decides how its stretch of rail is drawn. */
type Era = "ahead" | "today" | "behind";

const weekday = new Intl.DateTimeFormat("en-GB", { weekday: "short" });
const monthYear = new Intl.DateTimeFormat("en-GB", {
  month: "long",
  year: "numeric",
});
const asDate = (day: string) => new Date(`${day}T12:00:00`);
const monthOf = (day: string) => day.slice(0, 7);

/**
 * How many events each side of today starts with, and how many more each
 * further stretch brings. Days are shown whole, so a side holds the fewest
 * days that reach this many events.
 */
const EVENTS_PER_STRETCH = 20;
const eventsOf = (group: DayGroup) => group.events.length;
const dayId = (day: string) => `timeline-day-${day}`;

/**
 * For each day down the rail, the month to name there: the month's key at
 * the first day in it, and nothing at the days that follow in the same one.
 */
function monthsEntered(days: Array<string>): Array<string | undefined> {
  return days.map((day, index) => {
    const previous = days[index - 1];
    return previous !== undefined && monthOf(previous) === monthOf(day)
      ? undefined
      : monthOf(day);
  });
}

/**
 * One row of the timeline: a date column, the rail with this row's node on
 * it, and the content. The rail is drawn row by row and each row owns the
 * space under it, so the line never breaks. What is still to come hangs on
 * a dashed line; what has happened, on a solid one.
 */
function Row({
  era,
  date,
  node,
  fade,
  className,
  children,
}: {
  era: Era;
  /** Goes beside the rail on a wide screen, above the content on a narrow one. */
  date?: ReactNode;
  node?: ReactNode;
  /** The rail thins out here: time goes on past what is listed. */
  fade?: "in" | "out";
  className?: string;
  children?: ReactNode;
}) {
  return (
    <div
      className={cn(
        "grid grid-cols-[1.25rem_minmax(0,1fr)] gap-x-3 sm:grid-cols-[8rem_1.25rem_minmax(0,1fr)] sm:gap-x-4",
        className
      )}
    >
      <div className="col-start-2 row-start-1 sm:col-start-1 sm:text-end">
        {date}
      </div>
      <div
        aria-hidden
        className="relative col-start-1 row-span-2 row-start-1 sm:col-start-2 sm:row-span-1"
      >
        <span
          className={cn(
            "absolute inset-y-0 start-1/2 -translate-x-1/2 rtl:translate-x-1/2",
            era === "ahead"
              ? "border-input border-s-2 border-dashed"
              : "bg-input w-0.5",
            fade === "in" &&
              "[mask-image:linear-gradient(to_bottom,transparent,black_2.5rem)]",
            fade === "out" &&
              "[mask-image:linear-gradient(to_top,transparent,black_2.5rem)]"
          )}
        />
        {node}
      </div>
      <div className="col-start-2 row-start-2 min-w-0 sm:col-start-3 sm:row-start-1">
        {children}
      </div>
    </div>
  );
}

/** The mark a day leaves on the rail: hollow until the day has come. */
function DayNode({ era, overdue }: { era: Era; overdue: boolean }) {
  return (
    <span
      className={cn(
        "ring-background absolute start-1/2 top-[1.125rem] size-3 -translate-x-1/2 rounded-full ring-4 rtl:translate-x-1/2",
        era === "ahead"
          ? "bg-background border-2"
          : overdue
            ? "bg-warning"
            : "bg-muted-foreground",
        era === "ahead" &&
          (overdue ? "border-warning" : "border-muted-foreground")
      )}
    />
  );
}

const BRANCH_KINDS: Array<TimelineEvent["kind"]> = [
  "deployment",
  "merge_down",
  "merged",
];

/**
 * Where the event went, drawn instead of told: the status an issue is in
 * now, with the one it left before it, or the branch code went into.
 */
function Move({ event }: { event: TimelineEvent }) {
  if (!event.to) return null;
  const arrow = (
    <>
      <ArrowRightIcon
        aria-hidden
        className="text-muted-foreground size-3.5 shrink-0 rtl:rotate-180"
      />
      <span className="sr-only">to</span>
    </>
  );
  if (BRANCH_KINDS.includes(event.kind)) {
    return (
      <span className="inline-flex flex-wrap items-center gap-1.5">
        {event.from ? (
          <Badge variant="secondary" className="font-mono">
            {event.from}
          </Badge>
        ) : null}
        {arrow}
        <Badge variant="secondary" className="font-mono">
          {event.to}
        </Badge>
      </span>
    );
  }
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      {event.from ? (
        <>
          <span className="text-muted-foreground">{event.from}</span>
          {arrow}
        </>
      ) : null}
      <StatusTag
        tone={
          event.statusCategory ? CATEGORY_TONE[event.statusCategory] : "neutral"
        }
      >
        {event.to}
      </StatusTag>
    </span>
  );
}

/**
 * One event in two lines. The first is what it is about and where it went;
 * the second, kept quiet, is the kind of event, who, and what else there is.
 */
function EventRow({
  event,
  showProject,
}: {
  event: TimelineEvent;
  showProject: boolean;
}) {
  const meta = KIND_META[event.kind];
  const overdue = isOverdue(event);
  const time = timeOfDay(event.at);
  const facts = [
    event.person,
    event.note,
    showProject ? event.projectName : null,
  ].filter((fact) => fact !== null);
  return (
    <li className="flex items-start gap-3 px-4 py-2.5">
      <span
        className={cn(
          "mt-0.5 grid size-8 shrink-0 place-items-center rounded-full",
          TONE_DISC[overdue ? "warning" : meta.tone]
        )}
      >
        <meta.icon aria-hidden className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm leading-6">
          <ExternalLink href={event.url} className="text-pretty">
            <span className="text-heading font-semibold">{event.subject}</span>
            {event.summary ? ` ${event.summary}` : null}
            {meta.verb ? ` ${meta.verb}` : null}
          </ExternalLink>
          <Move event={event} />
        </div>
        <p className="text-muted-foreground text-xs leading-5 text-pretty">
          {overdue ? (
            <span className="text-warning font-medium tabular-nums">
              Overdue by {plural(-daysUntil(event.at), "day")}
              {" · "}
            </span>
          ) : null}
          <span className="text-paragraph font-medium">{meta.label}</span>
          {facts.map((fact) => ` · ${fact}`)}
        </p>
      </div>
      {time ? (
        <time
          dateTime={event.at}
          className="text-muted-foreground text-xs leading-6 tabular-nums"
        >
          {time}
        </time>
      ) : null}
    </li>
  );
}

/** A day's events in one panel, tied to its node by a short stub of line. */
function DayPanel({
  events,
  showProject,
  today = false,
}: {
  events: Array<TimelineEvent>;
  showProject: boolean;
  today?: boolean;
}) {
  return (
    <div className="relative">
      {today ? null : (
        <span
          aria-hidden
          className="bg-border absolute -start-3 top-6 hidden h-px w-3 sm:block"
        />
      )}
      <ul
        className={cn(
          "bg-card divide-y rounded-md border",
          today && "border-primary"
        )}
      >
        {events.map((event) => (
          <EventRow key={event.key} event={event} showProject={showProject} />
        ))}
      </ul>
    </div>
  );
}

function Day({
  group,
  era,
  showProject,
}: {
  group: DayGroup;
  era: Era;
  showProject: boolean;
}) {
  const date = asDate(group.day);
  return (
    <section
      id={dayId(group.day)}
      // Where the reader is taken when "show more" brings this day in.
      tabIndex={-1}
      aria-label={`${formatWeekday(group.day)}, ${relativeDay(group.day)}`}
      className="focus-visible:focus-ring rounded-md outline-none"
    >
      <Row
        era={era}
        node={<DayNode era={era} overdue={group.events.some(isOverdue)} />}
        date={
          <h3 className="pt-1.5 pb-2 sm:pb-0">
            <span className="inline-flex items-baseline gap-1.5">
              <span className="text-paragraph text-sm">
                {weekday.format(date)}
              </span>
              <span className="text-heading text-2xl leading-8 font-semibold tabular-nums">
                {date.getDate()}
              </span>
            </span>
            <span className="text-muted-foreground ms-2 text-xs sm:ms-0 sm:block">
              {relativeDay(group.day)}
            </span>
          </h3>
        }
      >
        <div className="pb-6">
          <DayPanel events={group.events} showProject={showProject} />
        </div>
      </Row>
    </section>
  );
}

/** A month's name where the rail enters it, and a section's name and count. */
function Label({
  era,
  month,
  heading,
  count,
  fade,
}: {
  era: Era;
  month?: string;
  heading?: string;
  count?: number;
  fade?: "in";
}) {
  return (
    <Row
      era={era}
      fade={fade}
      date={
        month ? (
          <p className="text-heading pb-3 text-sm font-semibold">
            {monthYear.format(asDate(`${month}-01`))}
          </p>
        ) : null
      }
    >
      {heading ? (
        <h2 className="text-heading flex items-baseline gap-2 pb-3 text-base font-semibold">
          {heading}
          <span className="text-muted-foreground text-sm font-normal tabular-nums">
            {plural(count ?? 0, "event")}
          </span>
        </h2>
      ) : null}
    </Row>
  );
}

/**
 * The end of what one side shows while it has days left: a button for the
 * next stretch, and how far the side has got.
 */
function More({
  era,
  days,
  label,
  noun,
  onMore,
  ref,
}: {
  era: Era;
  days: Revealed<DayGroup>;
  label: string;
  /** The side's days, in the plural: "days behind". */
  noun: string;
  onMore: () => void;
  ref?: (element: HTMLDivElement | null) => void;
}) {
  if (days.hidden === 0) return null;
  return (
    <Row era={era}>
      <div
        ref={ref}
        className="flex flex-wrap items-center gap-x-3 gap-y-1 pb-6"
      >
        <Button variant="outline" size="sm" onClick={onMore}>
          {label}
        </Button>
        <span className="text-muted-foreground text-xs tabular-nums">
          {days.visible.length} of {days.visible.length + days.hidden} {noun}{" "}
          shown
        </span>
      </div>
    </Row>
  );
}

/**
 * Shows a side's next stretch at the reader's own asking and takes them to
 * the first day it brought in, which is where the button was.
 */
function showFrom(days: Revealed<DayGroup>, first: DayGroup | undefined) {
  flushSync(days.more);
  if (first) {
    document.getElementById(dayId(first.day))?.focus({ preventScroll: true });
  }
}

/**
 * The timeline as one rail. Time runs up the page: the furthest day ahead
 * is at the top, today is the green line across the middle, and each day
 * below it is one further back. Each side starts with the days nearest
 * today and shows more a stretch at a time: the days behind as the reader
 * scrolls down to them, the days ahead when asked, since they open upwards.
 */
export function TimelineRail({
  ahead,
  behind,
  filtered,
  showProject,
}: {
  /** Today and later, soonest day first. */
  ahead: Array<DayGroup>;
  /** Before today, most recent day first. */
  behind: Array<DayGroup>;
  /** Some events are hidden by the screen's filters. */
  filtered: boolean;
  /** Name each event's Project: there is more than one on the timeline. */
  showProject: boolean;
}) {
  const todayKey = dayKey(new Date().toISOString());
  const today = ahead[0]?.day === todayKey ? ahead[0] : null;
  const coming = today ? ahead.slice(1) : ahead;
  const comingDays = useReveal(coming, EVENTS_PER_STRETCH, eventsOf);
  const behindDays = useReveal(behind, EVENTS_PER_STRETCH, eventsOf);
  const behindEnd = useWhenNear(behindDays.more, behindDays.visible.length);
  const count = (groups: Array<DayGroup>) =>
    groups.reduce((sum, group) => sum + group.events.length, 0);

  // Later days sit higher, so the days ahead are laid out furthest first.
  const comingShown = [...comingDays.visible].reverse();
  const months = monthsEntered([
    ...comingShown.map((group) => group.day),
    todayKey,
    ...behindDays.visible.map((group) => group.day),
  ]);
  const comingRows = comingShown.map((group, index) => ({
    group,
    month: months[index],
  }));
  const todayMonth = months[comingShown.length];
  const behindRows = behindDays.visible.map((group, index) => ({
    group,
    month: months[comingShown.length + 1 + index],
  }));

  return (
    <div className="flex flex-col">
      <Label
        era="ahead"
        fade="in"
        heading="Ahead"
        count={count(coming)}
        month={comingRows[0]?.month}
      />
      <More
        era="ahead"
        days={comingDays}
        label="Show later days"
        noun="days ahead"
        onMore={() => {
          // Later days sit higher, so the furthest of them comes first.
          showFrom(comingDays, comingDays.next.at(-1));
        }}
      />
      {comingRows.length === 0 ? (
        <Row era="ahead">
          <p className="text-muted-foreground pb-6 text-sm">
            {filtered
              ? "Nothing dated after today matches the filters."
              : "Nothing is dated after today: no sprint dates, Jira version dates or issue due dates."}
          </p>
        </Row>
      ) : (
        comingRows.map((row, index) => (
          <div key={row.group.day}>
            {index > 0 && row.month ? (
              <Label era="ahead" month={row.month} />
            ) : null}
            <Day group={row.group} era="ahead" showProject={showProject} />
          </div>
        ))
      )}

      {todayMonth ? <Label era="ahead" month={todayMonth} /> : null}
      <section aria-label={`Today, ${formatWeekday(todayKey)}`}>
        <Row
          era="today"
          node={
            <span className="absolute start-1/2 top-3 size-4 -translate-x-1/2 rtl:translate-x-1/2">
              <span className="bg-primary absolute inset-0 animate-ping rounded-full opacity-40 [animation-duration:2.4s] motion-reduce:hidden" />
              <span className="bg-primary ring-primary-subtle absolute inset-0 rounded-full ring-4" />
            </span>
          }
          date={
            <h3 className="pb-2 sm:pb-0">
              <span className="text-primary text-xl leading-10 font-semibold">
                Today
              </span>
              <span className="text-paragraph ms-2 text-xs sm:ms-0 sm:-mt-1.5 sm:block">
                {formatWeekday(todayKey)}
              </span>
            </h3>
          }
        >
          <div className="pb-8">
            {/* The line everything is measured from. */}
            <div className="flex h-10 items-center gap-3">
              <span className="bg-primary h-0.5 min-w-6 flex-1 rounded-full" />
              {today ? null : (
                <span className="text-muted-foreground text-xs">
                  {filtered
                    ? "Nothing dated today matches the filters"
                    : "Nothing is dated today"}
                </span>
              )}
            </div>
            {today ? (
              <DayPanel events={today.events} showProject={showProject} today />
            ) : null}
          </div>
        </Row>
      </section>

      <Label
        era="behind"
        heading="Behind"
        count={count(behind)}
        month={behindRows[0]?.month}
      />
      {behindRows.length === 0 ? (
        <Row era="behind">
          <p className="text-muted-foreground pb-6 text-sm">
            {filtered
              ? "Nothing before today matches the filters."
              : "Nothing is dated before today: no Releases, Deployments or passed dates."}
          </p>
        </Row>
      ) : (
        behindRows.map((row, index) => (
          <div key={row.group.day}>
            {index > 0 && row.month ? (
              <Label era="behind" month={row.month} />
            ) : null}
            <Day group={row.group} era="behind" showProject={showProject} />
          </div>
        ))
      )}
      <More
        ref={behindEnd}
        era="behind"
        days={behindDays}
        label="Show earlier days"
        noun="days behind"
        onMore={() => {
          showFrom(behindDays, behindDays.next[0]);
        }}
      />
      <Row era="behind" fade="out" className="h-10" />
    </div>
  );
}
