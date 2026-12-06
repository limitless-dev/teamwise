const relative = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

const UNITS: Array<[Intl.RelativeTimeFormatUnit, number]> = [
  ["year", 365 * 24 * 3600],
  ["month", 30 * 24 * 3600],
  ["day", 24 * 3600],
  ["hour", 3600],
  ["minute", 60],
];

/** "3 minutes ago", "yesterday", "just now". */
export function timeAgo(iso: string, now: Date = new Date()): string {
  const seconds = Math.round((new Date(iso).getTime() - now.getTime()) / 1000);
  if (Math.abs(seconds) < 45) return "just now";
  for (const [unit, size] of UNITS) {
    if (Math.abs(seconds) >= size) {
      return relative.format(Math.round(seconds / size), unit);
    }
  }
  return relative.format(Math.round(seconds / 60), "minute");
}

/**
 * How long something lasted or has lasted, in whole units: "9 days",
 * "5 hours", "under an hour". Until now, unless an end is given.
 */
export function formatAge(
  fromIso: string,
  to: Date | string = new Date()
): string {
  const end = typeof to === "string" ? new Date(to) : to;
  const hours = Math.floor(
    (end.getTime() - new Date(fromIso).getTime()) / 3_600_000
  );
  if (hours < 1) return "under an hour";
  if (hours < 24) return plural(hours, "hour");
  return plural(Math.floor(hours / 24), "day");
}

const dateTime = new Intl.DateTimeFormat("en", {
  dateStyle: "medium",
  timeStyle: "short",
});

export function formatDateTime(iso: string): string {
  return dateTime.format(new Date(iso));
}

/** 90 → "1 min 30 s", 600 → "10 min", 3600 → "1 h". */
export function formatSeconds(total: number): string {
  if (!Number.isFinite(total) || total <= 0) return "";
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  return [
    hours ? `${hours} h` : "",
    minutes ? `${minutes} min` : "",
    seconds ? `${seconds} s` : "",
  ]
    .filter(Boolean)
    .join(" ");
}

export function formatDuration(ms: number): string {
  return ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`;
}

/** "https://gitlab.example.com/x" → "gitlab.example.com". */
export function hostOf(url: string | null): string | null {
  if (!url) return null;
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

export function plural(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`;
}

// Day before month, as written here: "2 Dec 2026", "Wed 2 Dec".
const dateOnly = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium" });
const weekdayDate = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
});

/** "2 Dec 2026". Accepts an instant or a plain YYYY-MM-DD day. */
export function formatDate(value: string): string {
  return dateOnly.format(asLocalDay(value));
}

/** "Wed 2 Dec". */
export function formatWeekday(value: string): string {
  return weekdayDate.format(asLocalDay(value));
}

/** A plain day is taken as that day here, not as midnight in Greenwich. */
function asLocalDay(value: string): Date {
  const day = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return day
    ? new Date(Number(day[1]), Number(day[2]) - 1, Number(day[3]))
    : new Date(value);
}

/** The local calendar day of an instant or a plain day, as YYYY-MM-DD. */
export function dayKey(value: string): string {
  const date = asLocalDay(value);
  const pad = (part: number) => String(part).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Whole days from now until the given moment; negative once it has passed. */
export function daysUntil(value: string, now: Date = new Date()): number {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const then = asLocalDay(dayKey(value));
  return Math.round((then.getTime() - today.getTime()) / 86_400_000);
}

/** "today", "in 3 days", "2 days ago". */
export function relativeDay(value: string, now: Date = new Date()): string {
  return relative.format(daysUntil(value, now), "day");
}

/** 84.2 → "84.2%". */
export function formatPercent(value: number): string {
  return `${Math.round(value * 10) / 10}%`;
}
