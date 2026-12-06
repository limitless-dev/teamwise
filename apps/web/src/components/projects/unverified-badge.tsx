import { RefreshCwIcon } from "lucide-react";
import { toast } from "sonner";

import { Badge, Button, Spinner } from "@teamwise/ui";

import { errorMessage } from "@/lib/api/client";
import { useCheckAgain, type CheckableKind } from "@/hooks/api/use-projects";

const SYSTEM: Record<CheckableKind, string> = {
  "jira-sources": "Jira",
  repositories: "GitLab",
};

/**
 * Marks a Jira Source or Repository that was saved without Jira or GitLab
 * confirming it, and offers to ask again. The connection check asks too.
 */
export function UnverifiedBadge({
  kind,
  id,
  name,
}: {
  kind: CheckableKind;
  id: string;
  name: string;
}) {
  const check = useCheckAgain(kind);
  const system = SYSTEM[kind];

  return (
    <span className="flex shrink-0 items-center gap-1">
      <Badge
        variant="warning"
        title={`${system} has not confirmed this exists. Check again here, or run the connection check.`}
      >
        Not confirmed
      </Badge>
      <Button
        variant="ghost"
        size="xs"
        aria-label={`Check ${name} again`}
        disabled={check.isPending}
        onClick={() => {
          check.mutate(id, {
            // The name it was saved under may only have been its key or ID.
            onSuccess: (saved) =>
              toast.success(`${system} confirmed ${saved.name}.`),
            onError: (error) => toast.error(errorMessage(error)),
          });
        }}
      >
        {check.isPending ? (
          <Spinner data-icon="inline-start" />
        ) : (
          <RefreshCwIcon data-icon="inline-start" />
        )}
        Check again
      </Button>
    </span>
  );
}
