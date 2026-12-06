import { useState } from "react";
import { RefreshCwIcon, TriangleAlertIcon } from "lucide-react";
import { toast } from "sonner";

import type { Freshness } from "@teamwise/contracts";
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Spinner,
} from "@teamwise/ui";

import { errorMessage } from "@/lib/api/client";
import { formatSeconds, plural, timeAgo } from "@/lib/format";
import { useRefreshNow } from "@/hooks/api/use-dashboards";

/**
 * How current the data on a screen is, in two parts that `Page` places:
 * `FreshnessStatus` beside the title, and `FreshnessProblems` under the
 * heading. Every dashboard gives `Page` its view's `freshness`, so stale or
 * partial data is never shown as if it were whole.
 */

/** How many problems are listed before the rest are only counted. */
const SHOWN = 4;

/** The age of the data and the button that refreshes it now. */
export function FreshnessStatus({
  freshness,
}: {
  freshness: Array<Freshness>;
}) {
  const refresh = useRefreshNow();

  const fetched = freshness
    .map((entry) => entry.fetchedAt)
    .filter((at) => at !== null);
  const never = fetched.length < freshness.length;
  const oldest = fetched.length > 0 ? [...fetched].sort()[0]! : null;
  const busy = refresh.isPending || freshness.some((entry) => entry.running);
  const shortest = Math.min(...freshness.map((entry) => entry.intervalSeconds));

  return (
    <div className="flex items-center gap-3">
      <p
        className="text-muted-foreground max-w-56 text-xs text-pretty sm:text-end"
        aria-live="polite"
      >
        <span className="block">
          {oldest === null
            ? "Collecting this for the first time…"
            : never
              ? `Partly collected; the rest is on its way. Oldest reading ${timeAgo(oldest)}.`
              : `Updated ${timeAgo(oldest)}`}
        </span>
        {Number.isFinite(shortest) ? (
          <span className="block">
            Refreshes every {formatSeconds(shortest)}
          </span>
        ) : null}
      </p>
      <Button
        variant="outline"
        disabled={busy}
        onClick={() => {
          refresh.mutate(
            freshness.map((entry) => entry.kind),
            {
              onError: (error) => {
                toast.error(errorMessage(error));
              },
            }
          );
        }}
      >
        {busy ? (
          <Spinner data-icon="inline-start" />
        ) : (
          <RefreshCwIcon data-icon="inline-start" />
        )}
        Refresh now
      </Button>
    </div>
  );
}

/** What the last refresh could not read. Nothing when it read everything. */
export function FreshnessProblems({
  freshness,
}: {
  freshness: Array<Freshness>;
}) {
  const [showAll, setShowAll] = useState(false);

  const seen = new Set<string>();
  const problems = [
    ...freshness.flatMap((entry) => entry.problems),
    ...freshness
      .filter((entry) => entry.lastError)
      .map((entry) => ({
        subject: "Refresh",
        message: entry.lastError!,
      })),
  ].filter((problem) => {
    const id = `${problem.subject}|${problem.message}`;
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
  if (problems.length === 0) return null;
  const listed = showAll ? problems : problems.slice(0, SHOWN);

  return (
    <Alert variant="warning">
      <TriangleAlertIcon />
      <AlertTitle>
        {plural(problems.length, "thing")} could not be read at the last refresh
      </AlertTitle>
      <AlertDescription>
        <p>What is shown for these may be out of date or missing.</p>
        <ul className="mt-1.5 list-disc space-y-0.5 ps-5">
          {listed.map((problem) => (
            <li key={`${problem.subject}|${problem.message}`}>
              <span className="text-foreground font-medium">
                {problem.subject}:
              </span>{" "}
              {problem.message}
            </li>
          ))}
        </ul>
        {problems.length > SHOWN ? (
          <Button
            variant="link"
            size="xs"
            className="mt-1 h-auto px-0"
            onClick={() => {
              setShowAll((value) => !value);
            }}
          >
            {showAll ? "Show fewer" : `Show all ${problems.length}`}
          </Button>
        ) : null}
      </AlertDescription>
    </Alert>
  );
}
