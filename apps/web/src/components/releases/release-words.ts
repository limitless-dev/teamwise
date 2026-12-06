import { plural } from "@/lib/format";

import { dateOfDay, type Bucket, type Span, type Unit } from "./release-stats";

// Day before month, as everywhere in teamwise: "3 Dec", "3 Dec 2026".
const dayMonth = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
});
const dayMonthYear = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium" });
const weekdayDayMonth = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
});
const monthYear = new Intl.DateTimeFormat("en-GB", {
  month: "long",
  year: "numeric",
});
const monthOnly = new Intl.DateTimeFormat("en-GB", { month: "short" });

/** "3 Dec". */
export const sayDay = (day: number) => dayMonth.format(dateOfDay(day));

/** "3 Dec 2026". */
export const sayDayYear = (day: number) => dayMonthYear.format(dateOfDay(day));

/** A gap of days, which may be a half: "14 days", "18 days". */
export const sayDays = (days: number) => plural(Math.round(days), "day");

/**
 * The days a column covers, in words: "Thu 3 Dec", "27 Nov to 3 Dec",
 * "November 2026".
 */
export function sayBucket(bucket: Span, unit: Unit): string {
  if (unit === "day") return weekdayDayMonth.format(dateOfDay(bucket.start));
  if (unit === "month") return monthYear.format(dateOfDay(bucket.start));
  const last = bucket.end - 1;
  return last === bucket.start
    ? sayDay(last)
    : `${sayDay(bucket.start)} to ${sayDay(last)}`;
}

export const sayCount = (bucket: Bucket) =>
  bucket.releases.length === 0
    ? "No Release"
    : plural(bucket.releases.length, "Release");

/** A rate at the precision worth reading: 4.66 → "4.7", 2 → "2". */
export const sayRate = (value: number) => String(Math.round(value * 10) / 10);

export type Tick = {
  /** Where along the span, from 0 to 1. */
  at: number;
  label: string;
  /** A year, standing in for its January. */
  strong: boolean;
  /** Centred on its place (a day) or starting at it (a month). */
  centred: boolean;
  /** Left out where the chart is narrow: a month that starts no quarter. */
  minor: boolean;
};

/**
 * The dates written under a chart of the span: every seventh day back from
 * today over a month, the months over longer, the quarters once the months
 * would crowd. A January is written as its year.
 */
export function ticksOf(span: Span, unit: Unit): Array<Tick> {
  const length = span.end - span.start;
  const place = (day: number) => (day - span.start) / length;
  if (unit === "day") {
    const ticks: Array<Tick> = [];
    for (let day = span.end - 1; day >= span.start; day -= 7) {
      ticks.unshift({
        at: place(day + 0.5),
        label: sayDay(day),
        strong: false,
        centred: true,
        minor: false,
      });
    }
    return ticks;
  }
  const ticks: Array<Tick> = [];
  const first = dateOfDay(span.start);
  const quarters = length > 14 * 31;
  for (let months = 0; ; months++) {
    const date = new Date(first.getFullYear(), first.getMonth() + months, 1);
    const day = Math.floor(
      Date.UTC(date.getFullYear(), date.getMonth(), 1) / 86_400_000
    );
    if (day >= span.end) break;
    if (day < span.start) continue;
    if (quarters && date.getMonth() % 3 !== 0) continue;
    const january = date.getMonth() === 0;
    ticks.push({
      at: place(day),
      label: january ? String(date.getFullYear()) : monthOnly.format(date),
      strong: january,
      centred: false,
      minor: date.getMonth() % 3 !== 0,
    });
  }
  return ticks;
}

/** The top of a count axis: a round number at or above the largest count. */
export function axisTop(largest: number): number {
  for (const top of [2, 4, 6, 8, 10]) if (largest <= top) return top;
  return Math.ceil(largest / 10) * 10;
}
