import { useMemo, type ReactNode } from "react";

import { shownReference } from "@/lib/repositories";
import { useRepositoryLookup } from "@/hooks/api/use-repositories";
import { ShownReferenceContext } from "@/hooks/use-shown-reference";

/**
 * Lets everything below word Merge Request references by the Titles the
 * lead gave their Repositories, text a model wrote included.
 */
export function ShownReferences({ children }: { children: ReactNode }) {
  const lookup = useRepositoryLookup();
  const shown = useMemo(
    () => (reference: string) => shownReference(reference, lookup),
    [lookup]
  );
  return (
    <ShownReferenceContext value={shown}>{children}</ShownReferenceContext>
  );
}
