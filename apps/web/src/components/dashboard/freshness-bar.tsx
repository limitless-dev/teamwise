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

/** How many problems are listed before the rest are only counted. */
const SHOWN = 4;

/**
 * Says how current the data on a screen is, lets the lead refresh it now,
 * and lists anything the last refresh could not read. Every dashboard
 * carries one, so stale or partial data is never shown as if it were whole.
 */
export function FreshnessBar({ freshness }: { freshness: Array<Freshness> }) {
  const refresh = useRefreshNow();
  const [showAll, setShowAll] = useState(false);

  const fetched = freshness
    .map((entry) => entry.fetchedAt)
    .filter((at) => at !== null);
  const never = fetched.length < freshness.length;
  const oldest = fetched.length > 0 ? [...fetched].sort()[0]! : null;
  const busy = refresh.isPending || freshness.some((entry) => entry.running);
  const shortest = Math.min(...freshness.map((entry) => entry.intervalSeconds));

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
  const listed = showAll ? problems : problems.slice(0, SHOWN);

  return (
    <div className="flex flex-col gap-3">
      <div className="text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        {busy ? <Spinner className="size-3.5" /> : null}
        <span>
          {oldest === null
            ? "Collecting this for the first time…"
            : never
              ? `Partly collected; the rest is on its way. Oldest reading ${timeAgo(oldest)}.`
              : `Updated ${timeAgo(oldest)}.`}{" "}
          {Number.isFinite(shortest)
            ? `Refreshes every ${formatSeconds(shortest)}.`
            : null}
        </span>
        <Button
          variant="outline"
          size="xs"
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
          <RefreshCwIcon data-icon="inline-start" />
          Refresh now
        </Button>
      </div>

      {problems.length > 0 ? (
        <Alert variant="warning">
          <TriangleAlertIcon />
          <AlertTitle>
            {plural(problems.length, "thing")} could not be read at the last
            refresh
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
      ) : null}
    </div>
  );
}
