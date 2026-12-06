import type { EnvironmentsView } from "@teamwise/contracts";

import { plural } from "@/lib/format";

/** How many commits the size cue draws one mark each for. */
export const MAX_TICKS = 20;

/** "less than an hour", "5 hours", "3 days", "2 months": a length of time. */
export function waitedFor(iso: string, now: Date = new Date()): string {
  const hours = (now.getTime() - new Date(iso).getTime()) / 3_600_000;
  if (hours < 1) return "less than an hour";
  if (hours < 24) return plural(Math.round(hours), "hour");
  const days = Math.round(hours / 24);
  if (days < 60) return plural(days, "day");
  return plural(Math.round(days / 30), "month");
}

export type SummaryTone = "plain" | "waiting" | "behind" | "failing";

/**
 * The sentence above the Environments screen, in parts so each count can be
 * coloured by what it means. Merge commits are never counted.
 */
export function summarise(
  view: EnvironmentsView
): Array<{ text: string; tone: SummaryTone }> {
  const repositories = view.projects.flatMap((project) => project.repositories);
  const gaps = repositories.flatMap((repository) => repository.gaps);
  const waiting = gaps.filter((gap) => (gap.ahead?.count ?? 0) > 0).length;
  const behind = gaps.filter((gap) => (gap.behind?.count ?? 0) > 0).length;
  const unmeasured = gaps.filter((gap) => gap.problem !== null).length;
  const failing = repositories
    .flatMap((repository) => repository.environments)
    .filter((environment) => environment.pipeline?.status === "failed").length;

  const parts: Array<{ text: string; tone: SummaryTone }> = [
    {
      text:
        waiting === 0
          ? "No Deployment Path has commits waiting"
          : waiting === 1
            ? "1 Deployment Path has commits waiting"
            : `${waiting} Deployment Paths have commits waiting`,
      tone: waiting > 0 ? "waiting" : "plain",
    },
    { text: ", ", tone: "plain" },
    {
      text:
        behind === 0
          ? "none has commits only in its target"
          : behind === 1
            ? "1 has commits only in its target"
            : `${behind} have commits only in their target`,
      tone: behind > 0 ? "behind" : "plain",
    },
    { text: ", and ", tone: "plain" },
    {
      text:
        failing === 0
          ? "no Environment pipeline is failing"
          : failing === 1
            ? "1 Environment pipeline is failing"
            : `${failing} Environment pipelines are failing`,
      tone: failing > 0 ? "failing" : "plain",
    },
    { text: ".", tone: "plain" },
  ];
  if (unmeasured > 0) {
    parts.push({
      text: ` ${plural(unmeasured, "Gap")} could not be measured.`,
      tone: "plain",
    });
  }
  return parts;
}
