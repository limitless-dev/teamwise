import { TriangleAlertIcon } from "lucide-react";

import { Alert, AlertDescription, AlertTitle, Button } from "@teamwise/ui";

import type { ApiRequestError } from "@/lib/api/client";

/**
 * Explains that the item could not be confirmed and offers to save it
 * anyway, which matters while Jira or GitLab cannot be reached.
 */
export function UnverifiedNotice({
  error,
  pending,
  onSaveAnyway,
}: {
  error: ApiRequestError;
  pending: boolean;
  onSaveAnyway: () => void;
}) {
  return (
    <Alert variant="warning">
      <TriangleAlertIcon />
      <AlertTitle>{error.message}</AlertTitle>
      <AlertDescription>
        <p>
          Check the spelling. If you are sure it is right, you can save it
          unchecked. It stays marked &quot;Not confirmed&quot; until you check
          it again from this page, or the connection check reads it.
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="mt-2"
          disabled={pending}
          onClick={onSaveAnyway}
        >
          Save without checking
        </Button>
      </AlertDescription>
    </Alert>
  );
}
