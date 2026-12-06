import {
  EXCLUSIONS,
  type Category,
  type Exclusion,
  type ListedRepository,
} from "@teamwise/contracts";

const LABEL = Object.fromEntries(
  EXCLUSIONS.map(({ key, label }) => [key, label])
) as Record<Exclusion, string>;

/** The exclusions by the names the screens give them, in their fixed order. */
export const exclusionLabels = (exclusions: ReadonlyArray<Exclusion>) =>
  EXCLUSIONS.filter(({ key }) => exclusions.includes(key)).map(
    ({ key }) => LABEL[key]
  );

/** What applying a Category would switch off in one of its Repositories. */
export interface AppliedChange {
  repository: ListedRepository;
  /** By the names the screens give them. Empty: nothing would change. */
  switchedOff: Array<string>;
}

/**
 * What giving a Category's starting exclusions to the Repositories that
 * carry it would change. Applying only ever switches something off, so a
 * Repository already without all of them is listed with nothing to change.
 */
export function applyPreview(
  category: Category,
  repositories: ReadonlyArray<ListedRepository>
): Array<AppliedChange> {
  return repositories
    .filter((repository) => repository.categoryIds.includes(category.id))
    .map((repository) => ({
      repository,
      switchedOff: exclusionLabels(
        category.startsWithout.filter(
          (what) => !repository.excluded.includes(what)
        )
      ),
    }));
}
