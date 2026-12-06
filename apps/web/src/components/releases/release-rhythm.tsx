import { useRef, useState, type ReactNode } from "react";

import type { ReleasesView } from "@teamwise/contracts";
import { Card, cn } from "@teamwise/ui";

import { plural, timeAgo } from "@/lib/format";

import type {
  MadeRelease,
  Period,
  ReleaseStatistics,
  RepositoryStatistics,
} from "./release-stats";
import {
  axisTop,
  sayBucket,
  sayCount,
  sayDay,
  sayDays,
  sayDayYear,
  ticksOf,
} from "./release-words";

type Row =
  | { kind: "total" }
  | { kind: "group"; name: string }
  | { kind: "lane"; lane: RepositoryStatistics };

// The three columns of the chart are drawn apart, so a row must be the same
// height in each of them.
const HEIGHT = {
  head: "h-7",
  total: "h-28",
  group: "h-8",
  lane: "h-9",
  axis: "h-6",
} as const;

const LABEL = "text-muted-foreground text-xs font-medium";

/** How many Releases the note beside the pointer lists before it counts. */
const LISTED = 6;

const percent = (share: number) => `${share * 100}%`;

/**
 * When the Releases of the period were made. On top, how many per day, week
 * or month, every Repository together; under it one lane per Repository on
 * the same dates, a dot for each Release. Pointing anywhere names that
 * column's dates and the Releases in it, and a dot opens its tag in GitLab.
 */
export function ReleaseRhythm({
  statistics,
  projects,
  period,
}: {
  statistics: ReleaseStatistics;
  /** The Projects counted, to name each one above its Repositories. */
  projects: ReleasesView["projects"];
  period: Period;
}) {
  const { span, unit, buckets } = statistics;
  const length = span.end - span.start;
  const place = (day: number) => (day - span.start) / length;

  const plot = useRef<HTMLDivElement>(null);
  const [pointed, setPointed] = useState<{ bucket: number; y: number } | null>(
    null
  );
  const pointAt = (day: number, y: number) => {
    const bucket = buckets.findIndex(
      (each) => day >= each.start && day < each.end
    );
    setPointed(bucket === -1 ? null : { bucket, y });
  };
  const follow = (event: React.PointerEvent) => {
    const box = plot.current?.getBoundingClientRect();
    if (!box) return;
    const along = (event.clientX - box.left) / box.width;
    if (along < 0 || along >= 1) setPointed(null);
    else pointAt(span.start + along * length, event.clientY - box.top);
  };

  const lanes = new Map(
    statistics.repositories.map((lane) => [lane.repository.repositoryId, lane])
  );
  const rows: Array<Row> = [
    { kind: "total" },
    ...projects.flatMap((project): Array<Row> => [
      ...(projects.length > 1
        ? [{ kind: "group" as const, name: project.projectName }]
        : []),
      ...project.repositories.flatMap((repository): Array<Row> => {
        const lane = lanes.get(repository.repositoryId);
        return lane ? [{ kind: "lane", lane }] : [];
      }),
    ]),
  ];

  const top = axisTop(
    Math.max(0, ...buckets.map((bucket) => bucket.releases.length))
  );
  const ticks = ticksOf(span, unit);
  const hovered = pointed === null ? null : (buckets[pointed.bucket] ?? null);
  const hoveredAt =
    hovered === null ? 0 : place((hovered.start + hovered.end) / 2);

  return (
    // The note beside the pointer may reach past the card's edge.
    <Card className="gap-0 overflow-visible py-0">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 p-4">
        <h2 className="text-base font-semibold">When Releases were made</h2>
        <p className="text-muted-foreground text-sm">
          A dot is one Release, placed on the day it was made.
        </p>
      </div>

      <div className="@container border-t px-4 pt-2 pb-3">
        <div className="flex gap-x-3">
          {/* Names */}
          <div className="w-24 shrink-0 @2xl:w-40">
            <div className={cn(HEIGHT.head, LABEL, "flex items-center")}>
              Repository
            </div>
            {rows.map((row) =>
              row.kind === "total" ? (
                <div
                  key="total"
                  className={cn(HEIGHT.total, "relative flex items-center")}
                >
                  <span className="pe-5 font-medium text-pretty">
                    All Repositories
                  </span>
                  <span
                    aria-hidden
                    className="text-muted-foreground absolute end-0 -top-2 text-[0.6875rem] leading-4 tabular-nums"
                  >
                    {top}
                  </span>
                  <span
                    aria-hidden
                    className="text-muted-foreground absolute end-0 -bottom-2 text-[0.6875rem] leading-4 tabular-nums"
                  >
                    0
                  </span>
                </div>
              ) : row.kind === "group" ? (
                <div
                  key={`group-${row.name}`}
                  className={cn(
                    HEIGHT.group,
                    "text-muted-foreground flex items-end truncate pb-1 text-xs font-medium tracking-wide uppercase"
                  )}
                >
                  {row.name}
                </div>
              ) : (
                <div
                  key={row.lane.repository.repositoryId}
                  className={cn(HEIGHT.lane, "flex items-center")}
                  title={row.lane.repository.gitlabPath}
                >
                  <span className="truncate">{row.lane.repository.name}</span>
                </div>
              )
            )}
          </div>

          {/* The dates */}
          <div
            ref={plot}
            className="relative min-w-0 flex-1"
            onPointerMove={follow}
            onPointerDown={follow}
            onPointerLeave={() => {
              setPointed(null);
            }}
          >
            <div className={cn(HEIGHT.head, LABEL, "flex items-center")}>
              Releases a {unit}
            </div>

            {/* Behind every row: the months, and the column pointed at. */}
            <div
              aria-hidden
              className={cn(
                "pointer-events-none absolute inset-x-0 top-7 bottom-6"
              )}
            >
              {ticks
                .filter((tick) => !tick.centred && tick.at > 0)
                .map((tick) => (
                  <div
                    key={tick.at}
                    className="border-chart-grid absolute inset-y-0 border-s"
                    style={{ left: percent(tick.at) }}
                  />
                ))}
              {hovered ? (
                <div
                  className="bg-muted absolute inset-y-0"
                  style={{
                    left: percent(place(hovered.start)),
                    width: percent((hovered.end - hovered.start) / length),
                  }}
                />
              ) : null}
            </div>

            {rows.map((row) =>
              row.kind === "total" ? (
                <div
                  key="total"
                  role="img"
                  aria-label={
                    statistics.busiest
                      ? `${plural(statistics.count, "Release")} in ${period.said}. The most in one ${unit}: ${statistics.busiest.releases.length}, ${sayBucket(statistics.busiest, unit)}.`
                      : `No Release in ${period.said}.`
                  }
                  className={cn(HEIGHT.total, "relative")}
                >
                  <div className="border-chart-grid absolute inset-x-0 top-0 border-t" />
                  <div className="border-chart-grid absolute inset-x-0 top-1/2 border-t" />
                  {buckets.map((bucket) =>
                    bucket.releases.length === 0 ? null : (
                      <div
                        key={bucket.start}
                        className="absolute inset-y-0 flex items-end justify-center px-px"
                        style={{
                          left: percent(place(bucket.start)),
                          width: percent((bucket.end - bucket.start) / length),
                        }}
                      >
                        {/* DGA's bars are square-cornered. */}
                        <div
                          className="bg-chart-brand-2 w-full max-w-6"
                          style={{
                            height: percent(bucket.releases.length / top),
                          }}
                        />
                      </div>
                    )
                  )}
                  <div className="border-border absolute inset-x-0 bottom-0 border-t" />
                  {statistics.count === 0 ? (
                    <p className="text-muted-foreground absolute inset-0 grid place-items-center text-sm">
                      No Release in {period.said}.
                    </p>
                  ) : null}
                </div>
              ) : row.kind === "group" ? (
                <div key={`group-${row.name}`} className={HEIGHT.group} />
              ) : (
                <Lane
                  key={row.lane.repository.repositoryId}
                  lane={row.lane}
                  place={place}
                  hovered={hovered}
                  onPoint={(release, element) => {
                    const box = plot.current?.getBoundingClientRect();
                    const at = element.getBoundingClientRect();
                    pointAt(release.day, box ? at.top - box.top : 0);
                  }}
                  onLeave={() => {
                    setPointed(null);
                  }}
                />
              )
            )}

            <div aria-hidden className={cn(HEIGHT.axis, "relative")}>
              {ticks.map((tick) =>
                // A month that starts at the very end has no room for its name.
                !tick.centred && tick.at > 0.95 ? null : (
                  <span
                    key={tick.at}
                    className={cn(
                      "absolute top-1.5 text-[0.6875rem] leading-4 whitespace-nowrap",
                      tick.minor && "hidden @2xl:inline",
                      tick.strong
                        ? "text-foreground font-medium"
                        : "text-muted-foreground",
                      tick.centred ? "-translate-x-1/2" : "ps-1"
                    )}
                    style={{ left: percent(tick.at) }}
                  >
                    {tick.label}
                  </span>
                )
              )}
            </div>

            {hovered && pointed ? (
              <div
                role="status"
                className="bg-tooltip text-tooltip-foreground pointer-events-none absolute z-20 w-max max-w-64 space-y-1 rounded-sm p-2 text-xs shadow-lg"
                style={{
                  left: percent(hoveredAt),
                  top: pointed.y,
                  transform: `translate(${
                    hoveredAt < 0.25
                      ? "-0.75rem"
                      : hoveredAt > 0.75
                        ? "calc(-100% + 0.75rem)"
                        : "-50%"
                  }, calc(-100% - 0.875rem))`,
                }}
              >
                <div>
                  <div className="text-sm font-semibold">
                    {sayCount(hovered)}
                  </div>
                  <div className="opacity-75">{sayBucket(hovered, unit)}</div>
                </div>
                {hovered.releases.length > 0 ? (
                  <ul className="space-y-0.5">
                    {hovered.releases
                      .slice(-LISTED)
                      .reverse()
                      .map((one) => (
                        <li
                          key={`${one.repositoryId}:${one.release.tag}`}
                          className="flex items-baseline gap-1.5"
                        >
                          <span className="font-mono font-medium">
                            {one.release.tag}
                          </span>
                          <span className="truncate">{one.repository}</span>
                          {unit === "day" ? null : (
                            <span className="ms-auto ps-2 whitespace-nowrap opacity-75">
                              {sayDay(one.day)}
                            </span>
                          )}
                        </li>
                      ))}
                    {hovered.releases.length > LISTED ? (
                      <li className="opacity-75">
                        and {hovered.releases.length - LISTED} more
                      </li>
                    ) : null}
                  </ul>
                ) : null}
              </div>
            ) : null}
          </div>

          {/* Each row in figures */}
          <div className="shrink-0">
            <Figures
              className={cn(HEIGHT.head, LABEL)}
              count="Releases"
              gap="Usual gap"
              last="Last Release"
            />
            {rows.map((row) =>
              row.kind === "total" ? (
                <Figures
                  key="total"
                  className={cn(HEIGHT.total, "font-medium")}
                  said={`All Repositories: ${plural(statistics.count, "Release")} in ${period.said}`}
                  count={statistics.count}
                  gap={
                    statistics.usualGap === null
                      ? null
                      : sayDays(statistics.usualGap)
                  }
                  last={
                    statistics.last?.release.at
                      ? timeAgo(statistics.last.release.at)
                      : null
                  }
                />
              ) : row.kind === "group" ? (
                <div key={`group-${row.name}`} className={HEIGHT.group} />
              ) : (
                <Figures
                  key={row.lane.repository.repositoryId}
                  className={HEIGHT.lane}
                  said={`${row.lane.repository.name}: ${plural(row.lane.made.length, "Release")} in ${period.said}`}
                  count={
                    row.lane.repository.problem === null
                      ? row.lane.made.length
                      : null
                  }
                  gap={
                    row.lane.usualGap === null
                      ? null
                      : sayDays(row.lane.usualGap)
                  }
                  last={
                    row.lane.last?.release.at
                      ? timeAgo(row.lane.last.release.at)
                      : null
                  }
                />
              )
            )}
          </div>
        </div>
      </div>
    </Card>
  );
}

/** One Repository's Releases of the period along the dates. */
function Lane({
  lane,
  place,
  hovered,
  onPoint,
  onLeave,
}: {
  lane: RepositoryStatistics;
  place: (day: number) => number;
  hovered: { start: number; end: number } | null;
  onPoint: (release: MadeRelease, element: HTMLElement) => void;
  onLeave: () => void;
}) {
  const { repository, made } = lane;
  return (
    <div className={cn(HEIGHT.lane, "relative")}>
      <div className="border-chart-grid absolute inset-x-0 top-1/2 border-t" />
      {repository.problem !== null ? (
        <p
          className="text-muted-foreground bg-card absolute start-0 top-1/2 max-w-full -translate-y-1/2 truncate pe-2 text-xs"
          title={repository.problem}
        >
          Its Releases could not be read.
        </p>
      ) : (
        made.map((one) => {
          const inHovered =
            hovered !== null &&
            one.day >= hovered.start &&
            one.day < hovered.end;
          const label = `${repository.name} ${one.release.tag}, ${sayDayYear(one.day)}${
            one.release.commitCount === null
              ? ""
              : `, ${plural(one.release.commitCount, "commit")}`
          }`;
          const dot = (
            <span
              aria-hidden
              className={cn(
                // The ring in the card's colour keeps two close dots apart.
                "bg-chart-brand-2 ring-card size-2.5 rounded-full ring-2 transition-transform",
                inHovered && "scale-140"
              )}
            />
          );
          const shared = {
            "aria-label": label,
            className:
              "focus-visible:focus-ring absolute top-1/2 grid size-6 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full",
            style: { left: percent(place(one.day)) },
            onFocus: (event: React.FocusEvent<HTMLElement>) => {
              onPoint(one, event.currentTarget);
            },
            onBlur: onLeave,
          };
          return one.release.url ? (
            <a
              key={one.release.tag}
              href={one.release.url}
              target="_blank"
              rel="noreferrer"
              {...shared}
            >
              {dot}
            </a>
          ) : (
            <span key={one.release.tag} role="img" tabIndex={0} {...shared}>
              {dot}
            </span>
          );
        })
      )}
    </div>
  );
}

/** The three figures at the end of a row, or the headings above them. */
function Figures({
  className,
  said,
  count,
  gap,
  last,
}: {
  className?: string;
  /** The row in words, for where the columns cannot be seen. */
  said?: string;
  count: ReactNode;
  gap: ReactNode;
  last: ReactNode;
}) {
  const none = <span className="text-muted-foreground">None</span>;
  return (
    <div className={cn("flex items-center gap-x-4 tabular-nums", className)}>
      {said ? <span className="sr-only">{said}</span> : null}
      <span aria-hidden={said ? true : undefined} className="w-14 text-end">
        {count}
      </span>
      <span className="hidden w-20 text-end @4xl:block">{gap ?? none}</span>
      <span className="hidden w-28 text-end @4xl:block">{last ?? none}</span>
    </div>
  );
}
