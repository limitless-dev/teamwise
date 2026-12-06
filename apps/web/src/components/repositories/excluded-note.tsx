import { Link } from "@tanstack/react-router";

import type { ExcludedRepository } from "@teamwise/contracts";
import { Tooltip, TooltipContent, TooltipTrigger } from "@teamwise/ui";

/**
 * The one line that says a screen is leaving Repositories out because the
 * lead Excluded them from it, so a Repository missing from the screen is
 * never a mystery. Nothing while none is Excluded.
 */
export function ExcludedNote({
  excluded,
  from,
}: {
  excluded: Array<ExcludedRepository>;
  /** What the screen shows, as the sentence ends: "unit tests". */
  from: string;
}) {
  if (excluded.length === 0) return null;
  const [first] = excluded;
  const oneProject = excluded.every(
    (repository) => repository.projectId === first!.projectId
  );
  const names = excluded.map((repository) => repository.name);
  const settings = "text-foreground underline underline-offset-4";
  return (
    <p className="text-muted-foreground text-sm text-pretty">
      {excluded.length === 1 ? (
        <>
          <span className="text-foreground">{names[0]}</span> is excluded from{" "}
          {from}, so nothing of it is read or shown here.
        </>
      ) : (
        <>
          <Tooltip>
            <TooltipTrigger
              render={
                <button
                  type="button"
                  className="text-foreground underline decoration-dotted underline-offset-4"
                />
              }
            >
              {excluded.length} Repositories
            </TooltipTrigger>
            <TooltipContent>{names.join(", ")}</TooltipContent>
          </Tooltip>{" "}
          are excluded from {from}, so nothing of them is read or shown here.
        </>
      )}{" "}
      {oneProject ? (
        <Link
          to="/settings/projects/$projectId"
          params={{ projectId: first!.projectId }}
          className={settings}
        >
          Change this in the Project&apos;s settings
        </Link>
      ) : (
        <Link to="/settings/projects" className={settings}>
          Change this in each Project&apos;s settings
        </Link>
      )}
    </p>
  );
}
