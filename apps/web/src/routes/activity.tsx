import { createFileRoute } from "@tanstack/react-router";
import {
  CircleCheckIcon,
  CircleXIcon,
  RefreshCwIcon,
  TriangleAlertIcon,
} from "lucide-react";

import { POLLING_KINDS } from "@teamwise/contracts";
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Skeleton,
  Spinner,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@teamwise/ui";

import {
  formatDateTime,
  formatDuration,
  formatSeconds,
  plural,
  timeAgo,
} from "@/lib/format";
import { actionLogQueryOptions, useActionLog } from "@/hooks/api/use-actions";
import { useRefreshNow, useRefreshStatus } from "@/hooks/api/use-dashboards";
import { usePages } from "@/hooks/use-table";
import { TablePager } from "@/components/dashboard/table-pager";
import { Page } from "@/components/layout/page";
import { QueryError } from "@/components/layout/query-error";

const ACTION_LABELS: Record<string, string> = {
  comment: "Comment",
  transition: "Status change",
  assign: "Reassignment",
  approve: "Approval",
};

const SCHEDULER_NOTE = {
  off: "Scheduled refreshes are switched off (POLLING_ENABLED=false). Data is collected only when you press a Refresh button.",
  unavailable:
    "Scheduled refreshes are not running because Redis could not be reached. Start the containers (pnpm docker:up) and restart the backend. Until then, data is collected only when you press a Refresh button.",
} as const;

const NO_ENTRIES: NonNullable<ReturnType<typeof useActionLog>["data"]> = [];

function ActivityPage() {
  const log = useActionLog();
  const status = useRefreshStatus();
  const refresh = useRefreshNow();
  const entries = log.data ?? NO_ENTRIES;
  const pages = usePages(entries, 10, "action-log");
  const busy =
    refresh.isPending ||
    (status.data?.kinds.some((kind) => kind.running) ?? false);

  return (
    <Page
      title="Activity"
      description="What teamwise has sent to Jira and GitLab on your behalf, and how its own data collection is doing."
    >
      <Card>
        <CardHeader>
          <CardTitle>Sent from teamwise</CardTitle>
          <CardDescription>
            Every comment, status change, reassignment and approval you
            confirmed here, newest first. Teamwise sends nothing on its own.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {log.isError ? (
            <QueryError error={log.error} onRetry={() => void log.refetch()} />
          ) : log.isPending ? (
            <Skeleton className="h-24 w-full" />
          ) : entries.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              Nothing has been sent yet. Actions are on the menu at the end of
              an issue or Merge Request row.
            </p>
          ) : (
            <div>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>When</TableHead>
                    <TableHead>On</TableHead>
                    <TableHead>What</TableHead>
                    <TableHead>Result</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pages.visible.map((entry) => (
                    <TableRow key={entry.id}>
                      <TableCell
                        className="text-muted-foreground whitespace-nowrap"
                        title={formatDateTime(entry.createdAt)}
                      >
                        {timeAgo(entry.createdAt)}
                      </TableCell>
                      <TableCell className="font-mono text-xs whitespace-nowrap">
                        {entry.target}
                      </TableCell>
                      <TableCell className="whitespace-normal">
                        <span className="text-muted-foreground">
                          {ACTION_LABELS[entry.action] ?? entry.action} in{" "}
                          {entry.system === "jira" ? "Jira" : "GitLab"}.
                        </span>{" "}
                        {entry.summary}
                      </TableCell>
                      <TableCell className="whitespace-normal">
                        {entry.succeeded ? (
                          <span className="text-success inline-flex items-center gap-1">
                            <CircleCheckIcon aria-hidden className="size-3.5" />
                            Sent
                          </span>
                        ) : (
                          <span className="text-destructive">
                            <span className="inline-flex items-center gap-1">
                              <CircleXIcon aria-hidden className="size-3.5" />
                              Not sent.
                            </span>{" "}
                            {entry.error}
                          </span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <TablePager pages={pages} noun="actions" className="px-0 pb-0" />
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Data collection</CardTitle>
          <CardDescription>
            Teamwise reads Jira and GitLab in the background and keeps the
            results, so screens open at once. The intervals are set under
            Settings, Refresh and thresholds.
          </CardDescription>
          <CardAction>
            <Button
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={() => {
                refresh.mutate(undefined);
              }}
            >
              {busy ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <RefreshCwIcon data-icon="inline-start" />
              )}
              Refresh everything
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent className="space-y-4">
          {status.data && status.data.scheduler !== "running" ? (
            <Alert variant="warning">
              <TriangleAlertIcon />
              <AlertTitle>Nothing is refreshing on a schedule</AlertTitle>
              <AlertDescription>
                {SCHEDULER_NOTE[status.data.scheduler]}
              </AlertDescription>
            </Alert>
          ) : null}
          {status.isError ? (
            <QueryError
              error={status.error}
              onRetry={() => void status.refetch()}
            />
          ) : !status.data ? (
            <Skeleton className="h-48 w-full" />
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Data</TableHead>
                  <TableHead>Last collected</TableHead>
                  <TableHead>Took</TableHead>
                  <TableHead>Every</TableHead>
                  <TableHead>State</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {status.data.kinds.map((kind) => {
                  const meta = POLLING_KINDS.find(
                    (candidate) => candidate.kind === kind.kind
                  );
                  const trouble = kind.lastError
                    ? kind.lastError
                    : kind.problems.length > 0
                      ? `${plural(kind.problems.length, "thing")} could not be read: ${kind.problems
                          .slice(0, 2)
                          .map((problem) => problem.subject)
                          .join(", ")}${kind.problems.length > 2 ? ", …" : ""}`
                      : null;
                  return (
                    <TableRow key={kind.kind}>
                      <TableCell className="font-medium">
                        {meta?.label ?? kind.kind}
                      </TableCell>
                      <TableCell className="text-muted-foreground whitespace-nowrap">
                        {kind.fetchedAt ? timeAgo(kind.fetchedAt) : "Never"}
                      </TableCell>
                      <TableCell className="text-muted-foreground tabular-nums">
                        {kind.durationMs === null
                          ? ""
                          : formatDuration(kind.durationMs)}
                      </TableCell>
                      <TableCell className="text-muted-foreground whitespace-nowrap">
                        {formatSeconds(kind.intervalSeconds)}
                      </TableCell>
                      <TableCell className="whitespace-normal">
                        {kind.running ? (
                          <span className="text-muted-foreground inline-flex items-center gap-1.5">
                            <Spinner className="size-3.5" />
                            Collecting
                          </span>
                        ) : trouble ? (
                          <span className="text-warning">{trouble}</span>
                        ) : kind.fetchedAt ? (
                          <span className="text-success">Complete</span>
                        ) : (
                          <span className="text-muted-foreground">Waiting</span>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </Page>
  );
}

export const Route = createFileRoute("/activity")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(actionLogQueryOptions()),
  component: ActivityPage,
});
