import type { FieldValues, Path, UseFormSetError } from "react-hook-form";

import { ApiRequestError, errorMessage } from "@/lib/api/client";

/**
 * Puts a rejected request's problems where the user can see them: on the
 * matching fields when the backend named them, otherwise on the form as a
 * whole (read it from `formState.errors.root`).
 */
export function applyServerError<Values extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<Values>,
  knownFields: ReadonlyArray<string>
): void {
  if (error instanceof ApiRequestError) {
    const onFields = error.issues.filter((issue) =>
      knownFields.includes(issue.path.split(".")[0] ?? "")
    );
    if (onFields.length > 0) {
      for (const issue of onFields) {
        setError(issue.path as Path<Values>, { message: issue.message });
      }
      return;
    }
  }
  setError("root", { message: errorMessage(error) });
}
