import type { RepositoryReleases } from "@teamwise/contracts";

const DAY_MS = 86_400_000;

/** The longest window the Releases screen counts over, in days. */
export const WINDOW_DAYS = 90;
export const RECENT_DAYS = 30;

/** How many Releases would be listed before the rest are folded away. */
export const LISTED_RELEASES = 8;

export type ReleaseCounts = {
  /** Releases made in the last 30 and 90 days, by their tag's date. */
  recent: number;
  window: number;
  /** Releases whose tag carries no date, so they cannot be placed. */
  undated: number;
  /** How many days ago each Release in the 90-day window was made. */
  daysAgo: Array<number>;
};

/** Counts a Project's Releases across all its Repositories. */
export function countReleases(
  repositories: Array<RepositoryReleases>,
  now: number = Date.now()
): ReleaseCounts {
  const releases = repositories.flatMap((repository) => repository.releases);
  const daysAgo = releases
    .map((release) => release.at)
    .filter((at) => at !== null)
    .map((at) => (now - Date.parse(at)) / DAY_MS)
    .filter((days) => days >= 0 && days <= WINDOW_DAYS);
  return {
    recent: daysAgo.filter((days) => days <= RECENT_DAYS).length,
    window: daysAgo.length,
    undated: releases.filter((release) => release.at === null).length,
    daysAgo,
  };
}
