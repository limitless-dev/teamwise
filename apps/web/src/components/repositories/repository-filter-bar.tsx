import {
  FilterResults,
  TableFiltration,
} from "@/components/dashboard/table-filters";

import type { useRepositoryFilters } from "./repository-filters";

/**
 * The Filter button of a screen of Repository cards, and under it what is
 * filtered by. Nothing while there is nothing to tell the Repositories
 * apart by: one Repository, and no Category among them.
 */
export function RepositoryFilterBar({
  repositories,
}: {
  repositories: Pick<
    ReturnType<typeof useRepositoryFilters>,
    "filters" | "shown" | "total"
  >;
}) {
  const { filters, shown, total } = repositories;
  if (filters.groups.length === 0) return null;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex justify-end">
        <TableFiltration filters={filters} size="sm" />
      </div>
      <FilterResults
        filters={filters}
        shown={shown}
        total={total}
        noun="Repositories"
      />
    </div>
  );
}
