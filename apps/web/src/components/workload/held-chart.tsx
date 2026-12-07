import type { PersonPast } from "@teamwise/contracts";
import { cn } from "@teamwise/ui";

import { formatDate } from "@/lib/format";

import { sayCount, shortNames } from "./workload-helpers";

/** The height the tallest column is drawn at, in pixels. */
const TALLEST = 88;

/**
 * A person's past on one board: how many issues they held in each closed
 * sprint, oldest first, then what they hold in the sprint under way, with
 * their Usual drawn across. One figure a sprint, and nothing about what was
 * finished: that is said of a Team or a Project only.
 */
export function HeldChart({ past }: { past: PersonPast }) {
  const names = shortNames(past.sprints.map((sprint) => sprint.name));
  const top = Math.max(
    1,
    past.usual ?? 0,
    past.heldNow ?? 0,
    ...past.sprints.map((sprint) => sprint.held)
  );
  const height = (count: number) => Math.round((count / top) * TALLEST);

  const said = [
    ...past.sprints.map((sprint) => `${sprint.name}: ${sprint.held}`),
    ...(past.heldNow === null ? [] : [`now: ${past.heldNow}`]),
    ...(past.usual === null ? [] : [`Usual: ${sayCount(past.usual)}`]),
  ].join(", ");

  const column = (
    key: string,
    count: number,
    label: string,
    title: string,
    tone: "counted" | "before" | "now"
  ) => (
    <li
      key={key}
      title={title}
      className="flex min-w-6 flex-1 flex-col items-center gap-1"
    >
      <span
        className={cn(
          "text-xs tabular-nums",
          tone === "now" ? "font-semibold" : "text-muted-foreground"
        )}
      >
        {count}
      </span>
      <span className="flex w-full flex-1 items-end justify-center">
        <span
          className={cn(
            "w-full max-w-7",
            count === 0
              ? "bg-chart-grid"
              : tone === "now"
                ? "bg-chart-brand-1"
                : tone === "counted"
                  ? "bg-chart-brand-2"
                  : "bg-chart-brand-3"
          )}
          style={{ height: Math.max(2, height(count)) }}
        />
      </span>
      <span
        className={cn(
          "max-w-full truncate text-xs",
          tone === "now" ? "font-medium" : "text-muted-foreground"
        )}
      >
        {label}
      </span>
    </li>
  );

  return (
    <div role="img" aria-label={`Issues held, sprint by sprint. ${said}`}>
      <div className="relative" aria-hidden>
        <ol
          className="flex items-stretch gap-1.5"
          style={{ height: TALLEST + 44 }}
        >
          {past.sprints.map((sprint, index) =>
            column(
              String(sprint.id),
              sprint.held,
              names[index]!,
              `${sprint.name}${sprint.closedAt ? `, closed ${formatDate(sprint.closedAt)}` : ""}: held ${sprint.held}${sprint.counted ? "" : " (not in the Usual)"}`,
              sprint.counted ? "counted" : "before"
            )
          )}
          {past.heldNow === null
            ? null
            : column(
                "now",
                past.heldNow,
                "Now",
                `In the sprint under way: holds ${past.heldNow}`,
                "now"
              )}
        </ol>
        {past.usual === null ? null : (
          <div
            className="border-foreground/60 pointer-events-none absolute inset-x-0 border-t border-dashed"
            // The labels under the columns take 20px; the columns stand on them.
            style={{ bottom: 20 + height(past.usual) }}
          />
        )}
      </div>
      <p className="text-muted-foreground mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
        {past.usual === null ? (
          <span>
            No Usual yet: it takes two closed sprints with them in it.
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden
              className="border-foreground/60 w-5 border-t border-dashed"
            />
            Usual {sayCount(past.usual)}
          </span>
        )}
        {past.sprints.some((sprint) => !sprint.counted) ? (
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden className="bg-chart-brand-3 size-2" />
            Not in the Usual
          </span>
        ) : null}
        {past.heldNow === null ? <span>No sprint is under way.</span> : null}
      </p>
    </div>
  );
}
