import type {
  AreaKnowledge,
  AreaStanding,
  KnowledgeView,
} from "@teamwise/contracts";

export const STANDING_LABEL: Record<AreaStanding, string> = {
  orphaned: "Nobody here",
  single_owner: "One person",
  shared: "Shared",
  unknown: "Not read",
};

/** Worst first: the order the lead should look in. */
export const STANDINGS: Array<AreaStanding> = [
  "orphaned",
  "single_owner",
  "shared",
  "unknown",
];

export const percent = (share: number) => `${Math.round(share * 100)}%`;

/** Every Area of every Repository, for the figures at the top of the page. */
export function summarise(view: KnowledgeView) {
  const areas = view.projects.flatMap((project) =>
    project.repositories.flatMap((repository) => repository.areas)
  );
  const count = (standing: AreaStanding) =>
    areas.filter((area) => area.standing === standing).length;
  return {
    areas: areas.length,
    orphaned: count("orphaned"),
    single: count("single_owner"),
    shared: count("shared"),
    /** Areas a "what if" leaves worse off than they are. */
    worse: areas.filter(
      (area) =>
        area.before !== null &&
        STANDINGS.indexOf(area.standing) < STANDINGS.indexOf(area.before)
    ).length,
  };
}

/** What an Area's Knowledge comes to, in a sentence. */
export function standingText(area: AreaKnowledge): string {
  switch (area.standing) {
    case "orphaned":
      return area.gone >= 0.995
        ? "Everyone who knew it has left."
        : `${percent(area.gone)} of what was known of it was held by people who have left.`;
    case "single_owner":
      return `${area.owner?.name ?? "One person"} holds almost all that anyone here knows of it.`;
    case "shared":
      return area.gone >= 0.3
        ? `Known by several, though ${percent(area.gone)} of it went with people who left.`
        : "Known by several people still here.";
    case "unknown":
      return "Nothing has been read of it yet.";
  }
}
