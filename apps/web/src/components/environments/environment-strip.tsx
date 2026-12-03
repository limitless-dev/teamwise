import { TriangleAlertIcon } from "lucide-react";

import type { EnvironmentState } from "@teamwise/contracts";
import { Badge, cn } from "@teamwise/ui";

import { formatDateTime, timeAgo } from "@/lib/format";
import { PipelineStatus } from "@/components/dashboard/markers";

/**
 * A Repository's Environments in flow order: the branch behind each, what
 * its latest pipeline said and how old its head commit is.
 */
export function EnvironmentStrip({
  environments,
}: {
  environments: Array<EnvironmentState>;
}) {
  return (
    <ol aria-label="Environments" className="flex flex-wrap gap-2">
      {environments.map((environment) => (
        <li
          key={environment.environmentId}
          className={cn(
            "flex min-w-36 flex-1 flex-col gap-1 rounded-md border px-3 py-2 sm:max-w-56",
            !environment.branchExists &&
              "border-warning-border bg-warning-subtle",
            environment.pipeline?.status === "failed" &&
              "border-destructive-border bg-destructive-subtle"
          )}
        >
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-medium">{environment.name}</span>
            {environment.isProduction ? (
              <Badge variant="secondary">production</Badge>
            ) : null}
          </div>
          {environment.branch === environment.name ? null : (
            <div className="text-muted-foreground font-mono text-xs break-all">
              {environment.branch}
            </div>
          )}
          {environment.branchExists ? (
            <>
              <PipelineStatus
                status={environment.pipeline?.status ?? null}
                url={environment.pipeline?.url}
              />
              <div className="text-muted-foreground text-xs">
                {environment.head?.at ? (
                  <span
                    title={`${environment.head.title} (${formatDateTime(environment.head.at)})`}
                  >
                    Last commit{" "}
                    <span className="whitespace-nowrap">
                      {timeAgo(environment.head.at)}
                    </span>
                  </span>
                ) : (
                  "Last commit not read"
                )}
              </div>
            </>
          ) : (
            <div className="text-warning flex items-start gap-1 text-xs">
              <TriangleAlertIcon
                aria-hidden
                className="mt-px size-3.5 shrink-0"
              />
              <span>
                GitLab has no branch named{" "}
                <code className="font-mono break-all">
                  {environment.branch}
                </code>
              </span>
            </div>
          )}
        </li>
      ))}
    </ol>
  );
}
