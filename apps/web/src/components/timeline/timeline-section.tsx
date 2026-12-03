import type { TimelineEvent } from "@teamwise/contracts";
import { Card, cn } from "@teamwise/ui";

import { daysUntil, formatWeekday, plural, relativeDay } from "@/lib/format";
import { ExternalLink } from "@/components/dashboard/markers";

import { isOverdue, KIND_META, type DayGroup } from "./kind-meta";

const AMBER = "text-warning";

function EventRow({ event }: { event: TimelineEvent }) {
  const meta = KIND_META[event.kind];
  const overdue = isOverdue(event);
  return (
    <li className="flex items-start gap-3">
      <meta.icon
        aria-hidden
        className={cn(
          "mt-0.5 size-4 shrink-0",
          overdue ? "text-warning" : "text-muted-foreground"
        )}
      />
      <div className="min-w-0 flex-1 space-y-0.5">
        <div className="text-sm font-medium text-pretty">
          <ExternalLink href={event.url}>{event.title}</ExternalLink>
        </div>
        {event.detail ? (
          <p className="text-muted-foreground text-sm text-pretty">
            {event.detail}
          </p>
        ) : null}
        <p className="text-muted-foreground flex flex-wrap gap-x-1.5 text-xs">
          {overdue ? (
            <span className={cn("font-medium tabular-nums", AMBER)}>
              Overdue by {plural(-daysUntil(event.at), "day")}
            </span>
          ) : null}
          <span className="text-foreground/80">
            {overdue ? "· " : null}
            {meta.label}
          </span>
          {event.projectName ? <span>· {event.projectName}</span> : null}
        </p>
      </div>
    </li>
  );
}

/** One half of the timeline: its days, each with the events dated on it. */
export function TimelineSection({
  title,
  groups,
  empty,
}: {
  title: string;
  groups: Array<DayGroup>;
  /** The sentence shown when there is nothing in this half. */
  empty: string;
}) {
  const count = groups.reduce((sum, group) => sum + group.events.length, 0);
  return (
    <section className="flex flex-col gap-3">
      <h2 className="flex items-baseline gap-2 text-base font-semibold">
        {title}
        <span className="text-muted-foreground text-sm font-normal tabular-nums">
          {count}
        </span>
      </h2>
      {groups.length === 0 ? (
        <p className="text-muted-foreground text-sm">{empty}</p>
      ) : (
        <Card className="gap-0 divide-y py-0">
          {groups.map((group) => (
            <div
              key={group.day}
              className="grid gap-x-6 gap-y-2 px-4 py-3 sm:grid-cols-[9rem_1fr]"
            >
              <h3 className="flex items-baseline gap-x-2 sm:flex-col">
                <span className="text-sm font-medium">
                  {formatWeekday(group.day)}
                </span>
                <span className="text-muted-foreground text-xs">
                  {relativeDay(group.day)}
                </span>
              </h3>
              <ul className="flex flex-col gap-3">
                {group.events.map((event) => (
                  <EventRow key={event.key} event={event} />
                ))}
              </ul>
            </div>
          ))}
        </Card>
      )}
    </section>
  );
}
