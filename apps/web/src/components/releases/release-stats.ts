import type { Release, RepositoryReleases } from "@teamwise/contracts";

const DAY_MS = 86_400_000;

// ── Days ────────────────────────────────────────────────────────────────────
// Everything here is counted in local calendar days. A moment is a day
// number with the part of the day gone by as its fraction, so a week is
// always seven days wide whatever the clocks did.

/** The local day a moment falls on, and how far into it, as one number. */
export function dayOf(moment: number): number {
  const date = new Date(moment);
  const midnight = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate()
  );
  return (
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY_MS +
    (moment - midnight.getTime()) / DAY_MS
  );
}

/** The local date of a day number, at its midnight. */
export function dateOfDay(day: number): Date {
  const utc = new Date(Math.floor(day) * DAY_MS);
  return new Date(utc.getUTCFullYear(), utc.getUTCMonth(), utc.getUTCDate());
}

const firstOfMonth = (date: Date, monthsOn = 0) =>
  Math.floor(
    Date.UTC(date.getFullYear(), date.getMonth() + monthsOn, 1) / DAY_MS
  );

// ── Periods ─────────────────────────────────────────────────────────────────

export type PeriodKey = "30d" | "90d" | "6m" | "12m" | "all";

export type Period = {
  key: PeriodKey;
  /** On the switch. */
  label: string;
  /** In a sentence, after "in". */
  said: string;
  /** The same length of time just before it: "than the 90 days before". */
  before: string;
  /** How many days it reaches back, today included. Null: as far as was read. */
  days: number | null;
};

export const PERIODS: Array<Period> = [
  {
    key: "30d",
    label: "30 days",
    said: "the last 30 days",
    before: "the 30 days before",
    days: 30,
  },
  {
    key: "90d",
    label: "90 days",
    said: "the last 90 days",
    before: "the 90 days before",
    days: 90,
  },
  {
    key: "6m",
    label: "6 months",
    said: "the last 6 months",
    before: "the 6 months before",
    days: 182,
  },
  {
    key: "12m",
    label: "12 months",
    said: "the last 12 months",
    before: "the 12 months before",
    days: 365,
  },
  {
    key: "all",
    label: "All",
    said: "all that teamwise read",
    before: "",
    days: null,
  },
];

export const DEFAULT_PERIOD: PeriodKey = "90d";

export const periodOf = (key: PeriodKey): Period =>
  PERIODS.find((period) => period.key === key) ?? PERIODS[1]!;

// ── What is counted ─────────────────────────────────────────────────────────

/** One dated Release and the Repository it was made in. */
export type MadeRelease = {
  release: Release;
  /** When, as a day number with its fraction. */
  day: number;
  repositoryId: string;
  repository: string;
};

/** Whole days: `start` is the first day in it, `end` the first day after. */
export type Span = { start: number; end: number };

/** What one column of the chart covers. */
export type Unit = "day" | "week" | "month";

export type Bucket = Span & { releases: Array<MadeRelease> };

export const KINDS = ["major", "minor", "patch", "other"] as const;
export type Kind = (typeof KINDS)[number];

/** A stretch of days without a Release. Still running when `to` is null. */
export type QuietStretch = { days: number; from: number; to: number | null };

export type RepositoryStatistics = {
  repository: RepositoryReleases;
  /** Its Releases in the period, oldest first. */
  made: Array<MadeRelease>;
  usualGap: number | null;
  /** Its newest dated Release, whenever it was made. */
  last: MadeRelease | null;
};

export type ReleaseStatistics = {
  span: Span;
  unit: Unit;
  buckets: Array<Bucket>;
  /** Releases made in the period. */
  count: number;
  /**
   * Releases made in the same length of time just before. Null when there is
   * no such time (the period is "All"), when it was not read in full, or
   * when the first Release read falls inside it.
   */
  previous: number | null;
  /** Releases a week over a short period, a month over a longer one. */
  rate: { value: number; per: "week" | "month" } | null;
  /** The middle one of the gaps, in days, between days with a Release. */
  usualGap: number | null;
  quiet: QuietStretch | null;
  /** The newest Release, whenever it was made, and the whole days since. */
  last: MadeRelease | null;
  sinceLast: number | null;
  /** Releases in the period by day of the week, Sunday first. */
  weekdays: Array<number>;
  kinds: Record<Kind, number>;
  /** The column with the most Releases; the latest one when several tie. */
  busiest: Bucket | null;
  /** The most columns in a row that each hold a Release. */
  run: number;
  /** The Release in the period with the most commits, of those measured. */
  largest: MadeRelease | null;
  repositories: Array<RepositoryStatistics>;
  /** Releases whose tag carries no date, so they cannot be placed. */
  undated: number;
  /**
   * Repositories with older Releases than teamwise read, when the period
   * reaches back past the oldest one read: counts before `before` fall short.
   */
  shortBefore: { before: number; repositories: Array<string> } | null;
};

/** The dated Releases of one Repository, oldest first. */
function madeIn(repository: RepositoryReleases): Array<MadeRelease> {
  return repository.releases
    .flatMap((release) =>
      release.at === null
        ? []
        : [
            {
              release,
              day: dayOf(Date.parse(release.at)),
              repositoryId: repository.repositoryId,
              repository: repository.name,
            },
          ]
    )
    .sort((a, b) => a.day - b.day);
}

/**
 * What a tag's name says about the step it took, read as a version number:
 * v3.0.0 is major, v2.4.0 minor, v2.4.1 a patch. Anything else (a date, a
 * release candidate, a word) is "other".
 */
export function kindOf(tag: string): Kind {
  const version = /^[^\d]*(\d+)\.(\d+)(?:\.(\d+))?$/.exec(tag.trim());
  if (!version) return "other";
  const [major, minor, patch] = version.slice(1).map((part) => Number(part));
  // A year in front is a date, not a version.
  if (major! >= 1900) return "other";
  if ((patch ?? 0) > 0) return "patch";
  return minor! > 0 ? "minor" : "major";
}

const within = (span: Span) => (made: MadeRelease) =>
  made.day >= span.start && made.day < span.end;

function median(values: Array<number>): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1
    ? sorted[middle]!
    : (sorted[middle - 1]! + sorted[middle]!) / 2;
}

/** The days that hold at least one Release, oldest first. */
const releaseDays = (made: Array<MadeRelease>) =>
  [...new Set(made.map((one) => Math.floor(one.day)))].sort((a, b) => a - b);

/**
 * The gaps that end inside the span: from one day with a Release to the
 * next. The gap leading to the first Release of the span counts when the
 * Release before it is known.
 */
function gapsIn(days: Array<number>, span: Span) {
  return days.flatMap((day, index) => {
    const earlier = days[index - 1];
    return earlier !== undefined && day >= span.start && day < span.end
      ? [{ days: day - earlier, from: earlier, to: day }]
      : [];
  });
}

function spanOf(period: Period, made: Array<MadeRelease>, today: number): Span {
  const end = today + 1;
  if (period.days !== null) return { start: end - period.days, end };
  const first = made[0];
  if (!first) return { start: end - 30, end };
  const start = Math.floor(first.day);
  // Over a year back the columns are calendar months, so start on a first.
  if (end - start > 366) return { start: firstOfMonth(dateOfDay(start)), end };
  return { start: Math.min(start, end - 7), end };
}

const unitOf = (span: Span): Unit =>
  span.end - span.start <= 31
    ? "day"
    : span.end - span.start <= 366
      ? "week"
      : "month";

function bucketsOf(
  span: Span,
  unit: Unit,
  made: Array<MadeRelease>
): Array<Bucket> {
  const spans: Array<Span> = [];
  if (unit === "month") {
    let start = span.start;
    while (start < span.end) {
      const next = firstOfMonth(dateOfDay(start), 1);
      spans.push({ start, end: Math.min(next, span.end) });
      start = next;
    }
  } else {
    // Counted back from today, so the newest column is always a whole one.
    const width = unit === "week" ? 7 : 1;
    for (let end = span.end; end > span.start; end -= width) {
      spans.unshift({ start: Math.max(span.start, end - width), end });
    }
  }
  return spans.map((each) => ({
    ...each,
    releases: made.filter(within(each)),
  }));
}

/**
 * Everything the Releases screen says about how often, how regularly and
 * when Releases were made, over one period and one set of Repositories.
 */
export function releaseStatistics(
  repositories: Array<RepositoryReleases>,
  periodKey: PeriodKey,
  now: number = Date.now()
): ReleaseStatistics {
  const period = periodOf(periodKey);
  const today = Math.floor(dayOf(now));
  const perRepository = repositories.map((repository) => ({
    repository,
    all: madeIn(repository),
  }));
  const all = perRepository
    .flatMap((each) => each.all)
    .sort((a, b) => a.day - b.day);

  const span = spanOf(period, all, today);
  const unit = unitOf(span);
  const made = all.filter(within(span));
  const buckets = bucketsOf(span, unit, made);
  const length = span.end - span.start;

  // Where the reading stops short: the oldest Release read of a Repository
  // that has older ones still in GitLab.
  const cut = perRepository.flatMap(({ repository, all: read }) =>
    repository.olderNotRead && read[0]
      ? [{ name: repository.name, before: read[0].day }]
      : []
  );
  const readInFull = (from: number) => cut.every((one) => one.before <= from);
  const shortFrom = cut.filter((one) => one.before > span.start);
  // The time before is worth comparing with only when the Releases read go
  // back across all of it: a first Release part-way through would make any
  // period look busier than the one before.
  const first = all[0];
  const comparable =
    first !== undefined &&
    first.day < span.start - length + 1 &&
    readInFull(span.start - length);

  const days = releaseDays(all);
  const gaps = gapsIn(days, span);
  const lastDay = days.at(-1);
  const sinceLast = lastDay === undefined ? null : today - lastDay;
  const stretches: Array<QuietStretch> = [
    ...gaps,
    ...(lastDay === undefined || sinceLast === null
      ? []
      : [{ days: sinceLast, from: lastDay, to: null }]),
  ];
  const quiet = stretches.reduce<QuietStretch | null>(
    (longest, stretch) =>
      stretch.days > 0 && (longest === null || stretch.days > longest.days)
        ? stretch
        : longest,
    null
  );

  let run = 0;
  let running = 0;
  for (const bucket of buckets) {
    running = bucket.releases.length > 0 ? running + 1 : 0;
    run = Math.max(run, running);
  }

  const weekdays = Array.from({ length: 7 }, () => 0);
  const kinds: Record<Kind, number> = {
    major: 0,
    minor: 0,
    patch: 0,
    other: 0,
  };
  for (const one of made) {
    weekdays[dateOfDay(one.day).getDay()]! += 1;
    kinds[kindOf(one.release.tag)] += 1;
  }

  return {
    span,
    unit,
    buckets,
    count: made.length,
    previous:
      period.days !== null && comparable
        ? all.filter(within({ start: span.start - length, end: span.start }))
            .length
        : null,
    rate:
      made.length === 0
        ? null
        : length <= 31
          ? { value: (made.length / length) * 7, per: "week" }
          : { value: (made.length / length) * 30, per: "month" },
    usualGap: median(gaps.map((gap) => gap.days)),
    quiet,
    last: all.at(-1) ?? null,
    sinceLast,
    weekdays,
    kinds,
    busiest: buckets.reduce<Bucket | null>(
      (most, bucket) =>
        bucket.releases.length > 0 &&
        bucket.releases.length >= (most?.releases.length ?? 0)
          ? bucket
          : most,
      null
    ),
    run,
    largest: made.reduce<MadeRelease | null>(
      (largest, one) =>
        one.release.commitCount !== null &&
        one.release.commitCount > (largest?.release.commitCount ?? 0)
          ? one
          : largest,
      null
    ),
    repositories: perRepository.map(({ repository, all: read }) => ({
      repository,
      made: read.filter(within(span)),
      usualGap: median(gapsIn(releaseDays(read), span).map((gap) => gap.days)),
      last: read.at(-1) ?? null,
    })),
    undated: repositories.reduce(
      (count, repository) =>
        count + repository.releases.filter((one) => one.at === null).length,
      0
    ),
    shortBefore:
      shortFrom.length === 0
        ? null
        : {
            before: Math.max(...shortFrom.map((one) => one.before)),
            repositories: shortFrom.map((one) => one.name),
          },
  };
}

/** Commits on production branches that are in no Release yet. */
export function waitingForRelease(repositories: Array<RepositoryReleases>) {
  const waiting = repositories.filter(
    (repository) => (repository.unreleased?.count ?? 0) > 0
  );
  const oldest = waiting
    .flatMap((repository) => repository.unreleased?.oldestAt ?? [])
    .sort()[0];
  return {
    commits: waiting.reduce(
      (sum, repository) => sum + (repository.unreleased?.count ?? 0),
      0
    ),
    repositories: waiting.map((repository) => repository.name),
    oldestAt: oldest ?? null,
    /** How many Repositories could be measured at all. */
    measured: repositories.filter(
      (repository) => repository.unreleased !== null
    ).length,
  };
}
