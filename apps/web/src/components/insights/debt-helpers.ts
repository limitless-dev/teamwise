import type { DebtView, Finding, FindingState } from "@teamwise/contracts";

import { plural } from "@/lib/format";

export const STATE_LABEL: Record<FindingState, string> = {
  open: "Open",
  tracked: "Tracked",
  accepted: "Accepted",
};
export const STATES: Array<FindingState> = ["open", "tracked", "accepted"];

export const KIND_LABEL: Record<Finding["kind"], string> = {
  hotspot: "Changes often",
  markers: "Full of notes",
};

/** Every Repository together, for the figures at the top of the page. */
export function summarise(view: DebtView) {
  const repositories = view.projects.flatMap((project) => project.repositories);
  const findings = repositories.flatMap((repository) => repository.findings);
  const open = findings.filter((finding) => finding.state === "open");
  return {
    repositories: repositories.length,
    read: repositories.filter((repository) => repository.code !== null).length,
    open: open.length,
    /** Open hotspots that needed at least one Fix. */
    bugProne: open.filter((finding) => finding.fixes > 0).length,
    fixes: open.reduce((sum, finding) => sum + finding.fixes, 0),
    /** Open Findings nobody still here has changed. */
    orphaned: open.filter(
      (finding) =>
        finding.people.total > 0 && finding.people.left === finding.people.total
    ).length,
    tracked: findings.filter((finding) => finding.state === "tracked").length,
    accepted: findings.filter((finding) => finding.state === "accepted").length,
    worsened: findings.filter((finding) => finding.worsened).length,
  };
}

/** "4 people, 1 has left", in as few words as say it. */
export function peopleText(people: Finding["people"]): string {
  if (people.total === 0) return "Nobody in this time";
  const parts = [plural(people.total, "person", "people")];
  if (people.left > 0) {
    parts.push(
      people.left === people.total
        ? people.total === 1
          ? "who has left"
          : "all have left"
        : `${people.left} left`
    );
  }
  if (people.unsorted > 0) parts.push(`${people.unsorted} not sorted`);
  return parts.join(", ");
}

export const formatCount = (value: number) =>
  new Intl.NumberFormat("en").format(value);
