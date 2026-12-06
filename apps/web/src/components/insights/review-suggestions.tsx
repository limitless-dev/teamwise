import { UsersRoundIcon } from "lucide-react";

import type { ReviewSuggestion } from "@teamwise/contracts";
import { Alert, AlertDescription, AlertTitle } from "@teamwise/ui";

import { plural } from "@/lib/format";
import { useShownReference } from "@/hooks/use-shown-reference";
import { ExternalLink } from "@/components/dashboard/markers";

/**
 * Open Merge Requests whose review would give a single-owner Area a second
 * person. A suggestion only: the lead asks for the review in GitLab.
 */
export function ReviewSuggestions({
  suggestions,
}: {
  suggestions: Array<ReviewSuggestion>;
}) {
  const shown = useShownReference();
  if (suggestions.length === 0) return null;
  return (
    <Alert variant="info">
      <UsersRoundIcon />
      <AlertTitle>
        {plural(suggestions.length, "review", "reviews")} that would spread
        Knowledge
      </AlertTitle>
      <AlertDescription>
        <ul className="flex flex-col gap-2">
          {suggestions.map((suggestion) => (
            <li key={suggestion.reference}>
              <ExternalLink
                href={suggestion.url}
                className="text-foreground font-mono text-xs font-medium"
              >
                {shown(suggestion.reference)}
              </ExternalLink>{" "}
              <span className="text-foreground">{suggestion.title}</span>{" "}
              changes <strong>{suggestion.area}</strong>, which only{" "}
              {suggestion.owner} knows. Ask{" "}
              <strong>{suggestion.suggested.name}</strong> to review it.{" "}
              {suggestion.reason}
            </li>
          ))}
        </ul>
      </AlertDescription>
    </Alert>
  );
}
