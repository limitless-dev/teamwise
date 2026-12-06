import type {
  Category,
  ListedRepository,
  RepositoryDirectory,
} from "@teamwise/contracts";

/** What a row of a list says of the Repository it is about, when it is about one. */
export const NO_CATEGORY = "No Category";

/**
 * The Repositories and Categories as one thing to look things up in. Built
 * once per reading of the directory, so screens can hold on to it.
 */
export interface RepositoryLookup {
  /** In the lead's order. */
  categories: Array<Category>;
  repositories: Array<ListedRepository>;
  repository: (repositoryId: string) => ListedRepository | null;
  /** A Repository's Categories, in the order of the lead's list. */
  categoriesOf: (repositoryId: string) => Array<Category>;
}

export function repositoryLookup(
  directory: RepositoryDirectory | undefined
): RepositoryLookup {
  const categories = directory?.categories ?? [];
  const repositories = directory?.repositories ?? [];
  const byId = new Map(
    repositories.map((repository) => [repository.repositoryId, repository])
  );
  const categoryById = new Map(
    categories.map((category) => [category.id, category])
  );
  return {
    categories,
    repositories,
    repository: (repositoryId) => byId.get(repositoryId) ?? null,
    categoriesOf: (repositoryId) =>
      (byId.get(repositoryId)?.categoryIds ?? []).flatMap(
        (id) => categoryById.get(id) ?? []
      ),
  };
}

/** Repositories under one heading. A null Category is those that carry none. */
export interface CategoryGroup<Row> {
  category: Category | null;
  repositories: Array<Row>;
}

/**
 * Lays Repositories out by Category: one group per Category in the order of
 * the lead's list, each Repository once, under the first Category it carries,
 * and those with none last. Inside a group the order they came in is kept.
 * When none of them carries a Category there is nothing to lay out by, and
 * the answer is null.
 */
export function groupByCategory<Row extends { repositoryId: string }>(
  repositories: Array<Row>,
  lookup: RepositoryLookup
): Array<CategoryGroup<Row>> | null {
  const first = (row: Row) => lookup.categoriesOf(row.repositoryId)[0] ?? null;
  if (repositories.every((row) => first(row) === null)) return null;
  const groups: Array<CategoryGroup<Row>> = [
    ...lookup.categories.map((category) => ({
      category,
      repositories: repositories.filter(
        (row) => first(row)?.id === category.id
      ),
    })),
    {
      category: null,
      repositories: repositories.filter((row) => first(row) === null),
    },
  ];
  return groups.filter((group) => group.repositories.length > 0);
}

/**
 * A Merge Request reference as a screen shows it: "Atlas API !318" when the
 * lead gave its Repository a Title, and GitLab's own "atlas/backend!318"
 * otherwise. `text` may be anything; what is not such a reference comes back
 * as it is. When two Repositories of that path go by different names, the
 * reference cannot say which is meant and is left as GitLab writes it.
 */
export function shownReference(text: string, lookup: RepositoryLookup): string {
  const at = text.lastIndexOf("!");
  if (at <= 0 || !/^\d+$/.test(text.slice(at + 1))) return text;
  const path = text.slice(0, at).toLowerCase();
  const names = new Set(
    lookup.repositories
      .filter((repository) => repository.gitlabPath.toLowerCase() === path)
      .map((repository) => (repository.titled ? repository.name : null))
  );
  const [name] = [...names];
  return names.size === 1 && name ? `${name} !${text.slice(at + 1)}` : text;
}
