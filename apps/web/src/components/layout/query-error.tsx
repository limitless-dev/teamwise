import { CircleAlertIcon } from "lucide-react";

import { Alert, AlertDescription, AlertTitle, Button } from "@teamwise/ui";

import { errorMessage } from "@/lib/api/client";

/** Shown in place of content when a query fails. */
export function QueryError({
  error,
  onRetry,
  title = "This could not be loaded",
}: {
  error: unknown;
  onRetry?: () => void;
  title?: string;
}) {
  return (
    <Alert variant="destructive">
      <CircleAlertIcon />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>
        <p>{errorMessage(error)}</p>
        {onRetry ? (
          <Button
            variant="outline"
            size="sm"
            className="mt-2"
            onClick={onRetry}
          >
            Try again
          </Button>
        ) : null}
      </AlertDescription>
    </Alert>
  );
}
