import { Badge, cn } from "@teamwise/ui";

import { useRepositoryLookup } from "@/hooks/api/use-repositories";

/**
 * The Categories a Repository carries, as badges beside its name. Nothing
 * for a Repository that carries none.
 */
export function CategoryBadges({
  repositoryId,
  className,
}: {
  repositoryId: string;
  className?: string;
}) {
  const categories = useRepositoryLookup().categoriesOf(repositoryId);
  if (categories.length === 0) return null;
  return (
    <span className={cn("inline-flex flex-wrap gap-1", className)}>
      <span className="sr-only">Categories:</span>
      {categories.map((category) => (
        <Badge key={category.id} variant="outline">
          {category.name}
        </Badge>
      ))}
    </span>
  );
}
