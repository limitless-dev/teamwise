import type { ReactNode } from "react";

import { groupByCategory, NO_CATEGORY } from "@/lib/repositories";
import { useRepositoryLookup } from "@/hooks/api/use-repositories";

/**
 * The Repository cards of one Project, laid out by Category: a heading per
 * Category in the order of the lead's list, each Repository once under the
 * first Category it carries. With no Category among them the cards are
 * simply listed, in the lead's own order.
 */
export function CategoryGroups<Row extends { repositoryId: string }>({
  repositories,
  children,
}: {
  repositories: Array<Row>;
  children: (repository: Row) => ReactNode;
}) {
  const lookup = useRepositoryLookup();
  const groups = groupByCategory(repositories, lookup);
  if (!groups) return <>{repositories.map(children)}</>;
  return (
    <>
      {groups.map((group) => (
        <div
          key={group.category?.id ?? "none"}
          role="group"
          aria-label={group.category?.name ?? NO_CATEGORY}
          className="flex flex-col gap-3"
        >
          <h3 className="flex items-center gap-3 text-sm font-medium">
            {group.category?.name ?? NO_CATEGORY}
            <span aria-hidden className="bg-border h-px flex-1" />
          </h3>
          {group.repositories.map(children)}
        </div>
      ))}
    </>
  );
}
