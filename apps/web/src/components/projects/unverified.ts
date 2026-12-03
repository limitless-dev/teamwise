import { ApiRequestError } from "@/lib/api/client";

const UNVERIFIED_CODES = new Set(["not_found_remotely", "could_not_verify"]);

/** True when the backend refused only because Jira or GitLab could not confirm the item. */
export function isUnverifiedError(error: unknown): error is ApiRequestError {
  return (
    error instanceof ApiRequestError &&
    error.code !== null &&
    UNVERIFIED_CODES.has(error.code)
  );
}
