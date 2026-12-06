import type { ReactNode } from "react";

import { Card, cn } from "@teamwise/ui";

import { plural } from "@/lib/format";

import {
  KINDS,
  type Kind,
  type Period,
  type ReleaseStatistics,
} from "./release-stats";
import { sayBucket, sayDay, sayDays } from "./release-words";

// Sunday first, as the working week here starts.
const WEEKDAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
];

const KIND_META: Record<Kind, { label: string; many: string; fill: string }> = {
  major: { label: "Major", many: "major", fill: "bg-chart-brand-1" },
  minor: { label: "Minor", many: "minor", fill: "bg-chart-brand-2" },
  patch: { label: "Patch", many: "patches", fill: "bg-chart-brand-3" },
  other: {
    label: "Other",
    many: "named another way",
    fill: "bg-muted-foreground/40",
  },
};

function Pattern({
  title,
  finding,
  children,
}: {
  title: string;
  /** What the picture shows, in a sentence. */
  finding: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card className="gap-4 p-4">
      <div className="space-y-1">
        <h3 className="text-muted-foreground text-xs font-medium">{title}</h3>
        <p className="text-base font-semibold text-pretty">{finding}</p>
      </div>
      {children}
    </Card>
  );
}

/** "Tuesdays", "Tuesdays and Thursdays", or nothing when no day stands out. */
function busiestDays(weekdays: Array<number>): string | null {
  const most = Math.max(...weekdays);
  if (most === 0) return null;
  const days = WEEKDAYS.filter((_, index) => weekdays[index] === most);
  return days.length > 2 ? null : days.map((day) => `${day}s`).join(" and ");
}

/**
 * What the Releases of the period have in common: the day of the week they
 * were made on, the step their tag names say they took, and the extremes.
 */
export function ReleasePatterns({
  statistics,
  period,
}: {
  statistics: ReleaseStatistics;
  period: Period;
}) {
  const { count, weekdays, kinds, unit, busiest, quiet, run, largest } =
    statistics;
  const most = Math.max(1, ...weekdays);
  const days = busiestDays(weekdays);
  // Tags that are not version numbers say nothing about the step taken.
  const versioned = count > 0 && kinds.other < count;
  const leading = KINDS.reduce((top, kind) =>
    kinds[kind] > kinds[top] ? kind : top
  );

  return (
    <div
      className={cn(
        "grid gap-4",
        versioned ? "lg:grid-cols-3" : "md:grid-cols-2"
      )}
    >
      <Pattern
        title="Day of the week"
        finding={
          count === 0
            ? `No Release in ${period.said}`
            : days === null
              ? "No one day stands out"
              : `Most on ${days}`
        }
      >
        <ol
          aria-label="Releases by day of the week"
          className="flex h-24 items-stretch gap-1.5"
        >
          {WEEKDAYS.map((day, index) => {
            const made = weekdays[index] ?? 0;
            return (
              <li
                key={day}
                title={`${day}: ${plural(made, "Release")}`}
                className="flex min-w-0 flex-1 flex-col items-center gap-1"
              >
                <span className="sr-only">
                  {day}: {plural(made, "Release")}
                </span>
                <span
                  aria-hidden
                  className="flex w-full flex-1 flex-col items-center justify-end gap-0.5"
                >
                  <span
                    className={cn(
                      "text-xs tabular-nums",
                      made === 0 && "text-muted-foreground"
                    )}
                  >
                    {made}
                  </span>
                  {/* A day with none keeps a mark on the line, so seven show. */}
                  <span
                    className={cn(
                      "w-full max-w-6",
                      made === 0 ? "bg-border h-px" : "bg-chart-brand-2"
                    )}
                    style={
                      made === 0
                        ? undefined
                        : { height: `${(made / most) * 100}%`, minHeight: 2 }
                    }
                  />
                </span>
                <span
                  aria-hidden
                  className="text-muted-foreground text-[0.6875rem] leading-4"
                >
                  {day.slice(0, 3)}
                </span>
              </li>
            );
          })}
        </ol>
      </Pattern>

      {versioned ? (
        <Pattern
          title="Kind of Release"
          finding={
            kinds[leading] === count
              ? `All ${count === 1 ? "one" : count} ${KIND_META[leading].many}`
              : `${kinds[leading]} of ${count} ${KIND_META[leading].many}`
          }
        >
          <div className="space-y-3">
            <div
              role="img"
              aria-label={KINDS.map(
                (kind) =>
                  `${kinds[kind]} ${KIND_META[kind].label.toLowerCase()}`
              ).join(", ")}
              className="flex h-2 w-full gap-0.5"
            >
              {KINDS.filter((kind) => kinds[kind] > 0).map((kind) => (
                <div
                  key={kind}
                  className={cn("h-full rounded-full", KIND_META[kind].fill)}
                  style={{ flexGrow: kinds[kind], flexBasis: 0 }}
                />
              ))}
            </div>
            <ul className="text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 text-xs">
              {KINDS.filter((kind) => kind !== "other" || kinds.other > 0).map(
                (kind) => (
                  <li key={kind} className="inline-flex items-center gap-1.5">
                    <span
                      aria-hidden
                      className={cn(
                        "size-2 rounded-full",
                        KIND_META[kind].fill
                      )}
                    />
                    <span>
                      <span className="text-foreground font-medium tabular-nums">
                        {kinds[kind]}
                      </span>{" "}
                      {KIND_META[kind].label}
                    </span>
                  </li>
                )
              )}
            </ul>
            <p className="text-muted-foreground text-xs text-pretty">
              Read from each tag&apos;s name: v3.0.0 is major, v2.4.0 minor,
              v2.4.1 a patch.
            </p>
          </div>
        </Pattern>
      ) : null}

      <Pattern
        title="Highs and lows"
        finding={
          quiet === null
            ? "No Release yet"
            : `${sayDays(quiet.days)} without a Release`
        }
      >
        <dl className="space-y-2.5 text-sm">
          {quiet ? (
            <Extreme
              term="Longest quiet stretch"
              detail={
                quiet.to === null
                  ? `since ${sayDay(quiet.from)}, still running`
                  : `${sayDay(quiet.from)} to ${sayDay(quiet.to)}`
              }
            >
              {sayDays(quiet.days)}
            </Extreme>
          ) : null}
          {busiest ? (
            <Extreme term={`Busiest ${unit}`} detail={sayBucket(busiest, unit)}>
              {plural(busiest.releases.length, "Release")}
            </Extreme>
          ) : null}
          {run > 0 ? (
            <Extreme term="Longest run" detail={`each ${unit} with a Release`}>
              {plural(run, unit)} in a row
            </Extreme>
          ) : null}
          {largest ? (
            <Extreme
              term="Largest Release"
              detail={`${largest.release.tag} of ${largest.repository}, of those measured`}
            >
              {plural(largest.release.commitCount ?? 0, "commit")}
            </Extreme>
          ) : null}
        </dl>
      </Pattern>
    </div>
  );
}

function Extreme({
  term,
  detail,
  children,
}: {
  term: string;
  detail: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-baseline justify-between gap-x-4">
      <dt className="text-muted-foreground shrink-0">{term}</dt>
      <dd className="min-w-0 text-end">
        <span className="font-medium tabular-nums">{children}</span>
        <span className="text-muted-foreground block text-xs">{detail}</span>
      </dd>
    </div>
  );
}
