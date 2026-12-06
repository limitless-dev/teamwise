import { useMemo } from "react";

import { NO_CATEGORY, type RepositoryLookup } from "@/lib/repositories";
import { useRepositoryLookup } from "@/hooks/api/use-repositories";
import { useFilters, type Facet } from "@/hooks/use-table";

/**
 * The two filters every list that is about Repositories offers: by
 * Repository and by Category. `idOf` says which Repository a row is about;
 * a row about none (a sprint, a Jira issue) has neither, and so is left out
 * as soon as either filter is on.
 */
export function repositoryFacets<Row>(
  lookup: RepositoryLookup,
  idOf: (row: Row) => string | null | undefined
): { repository: Facet<Row>; category: Facet<Row> } {
  return {
    repository: {
      label: "Repository",
      of: (row) => {
        const id = idOf(row);
        return id ? lookup.repository(id)?.name : null;
      },
    },
    category: {
      label: "Category",
      of: (row) => {
        const id = idOf(row);
        if (!id || !lookup.repository(id)) return null;
        const names = lookup.categoriesOf(id).map((category) => category.name);
        return names.length > 0 ? names : NO_CATEGORY;
      },
      order: lookup.categories.map((category) => category.name),
    },
  };
}

type Listed = { repositoryId: string };

/**
 * The Repository and Category filters of a screen that shows one card per
 * Repository. `narrow` leaves in each Project the Repositories the filters
 * keep, and drops a Project the filters emptied.
 */
export function useRepositoryFilters<
  Project extends { repositories: Array<Listed> },
>(projects: Array<Project> | undefined) {
  const lookup = useRepositoryLookup();
  const ids = useMemo(
    () =>
      (projects ?? []).flatMap((project) =>
        project.repositories.map((repository) => repository.repositoryId)
      ),
    [projects]
  );
  const facets = useMemo(
    () => repositoryFacets(lookup, (id: string) => id),
    [lookup]
  );
  const { filtered, ...filters } = useFilters(ids, facets, lookup);

  const kept = new Set(filtered);
  const on = filters.active.length > 0;
  return {
    filters,
    shown: filtered.length,
    total: ids.length,
    narrow: <Kept extends Project>(all: Array<Kept>): Array<Kept> =>
      !on
        ? all
        : all
            .map((project) => ({
              ...project,
              repositories: project.repositories.filter((repository) =>
                kept.has(repository.repositoryId)
              ),
            }))
            .filter((project) => project.repositories.length > 0),
  };
}
