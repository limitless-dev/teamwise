import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ClipboardIcon, PlayIcon, PlugZapIcon } from "lucide-react";
import { toast } from "sonner";

import type { CheckStatus, ConnectionCheckReport } from "@teamwise/contracts";
import {
  Button,
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  Skeleton,
  Spinner,
  Tabs,
  TabsList,
  TabsTrigger,
} from "@teamwise/ui";

import { errorMessage } from "@/lib/api/client";
import { formatDateTime, formatDuration, timeAgo } from "@/lib/format";
import {
  latestConnectionCheckQueryOptions,
  useLatestConnectionCheck,
  useRunConnectionCheck,
} from "@/hooks/api/use-connection-check";
import { reportAsText } from "@/components/connection-check/report-text";
import { ReportView } from "@/components/connection-check/report-view";
import { StatusIcon } from "@/components/connection-check/status";
import { STATUS_META } from "@/components/connection-check/status-meta";
import { Page } from "@/components/layout/page";
import { QueryError } from "@/components/layout/query-error";

const TALLY: Array<{ status: CheckStatus; label: string }> = [
  { status: "pass", label: "passed" },
  { status: "warn", label: "need attention" },
  { status: "fail", label: "failed" },
  { status: "skipped", label: "skipped" },
];

function Summary({ report }: { report: ConnectionCheckReport }) {
  const took =
    new Date(report.finishedAt).getTime() -
    new Date(report.startedAt).getTime();
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
      <dl className="flex flex-wrap items-center gap-x-5 gap-y-1">
        {TALLY.map(({ status, label }) => (
          <div key={status} className="flex items-center gap-1.5 text-sm">
            <StatusIcon status={status} />
            <dd className="font-semibold tabular-nums">
              {report.totals[status]}
            </dd>
            <dt className="text-muted-foreground">{label}</dt>
          </div>
        ))}
      </dl>
      <p
        className="text-muted-foreground text-sm"
        title={formatDateTime(report.startedAt)}
      >
        Ran {timeAgo(report.startedAt)} in {formatDuration(took)},{" "}
        {report.mode === "simulated"
          ? "against the simulator"
          : "against the real systems"}
        .
      </p>
    </div>
  );
}

function ConnectionCheckPage() {
  const latest = useLatestConnectionCheck();
  const run = useRunConnectionCheck();
  const [filter, setFilter] = useState<"all" | "attention">("all");

  const report = latest.data ?? null;
  const attentionCount = report ? report.totals.warn + report.totals.fail : 0;

  const start = () => {
    run.mutate(undefined, {
      onError: (error) => toast.error(errorMessage(error)),
    });
  };

  const copy = async () => {
    if (!report) return;
    try {
      await navigator.clipboard.writeText(reportAsText(report));
      toast.success("Report copied. It contains no addresses or tokens.");
    } catch {
      toast.error("The browser did not allow copying.");
    }
  };

  return (
    <Page
      title="Connection check"
      description="Reads one real sample of everything teamwise depends on, from Jira, GitLab and the LLM gateway, and shows what answered, what failed and why."
      actions={
        <>
          {report ? (
            <Button variant="outline" onClick={() => void copy()}>
              <ClipboardIcon data-icon="inline-start" />
              Copy as text
            </Button>
          ) : null}
          <Button onClick={start} disabled={run.isPending}>
            {run.isPending ? (
              <Spinner data-icon="inline-start" />
            ) : (
              <PlayIcon data-icon="inline-start" />
            )}
            {run.isPending
              ? "Checking…"
              : report
                ? "Run again"
                : "Run the check"}
          </Button>
        </>
      }
    >
      {latest.isPending ? (
        <div className="flex flex-col gap-4">
          <Skeleton className="h-6 w-2/3" />
          <Skeleton className="h-48 w-full" />
          <Skeleton className="h-48 w-full" />
        </div>
      ) : latest.isError ? (
        <QueryError
          error={latest.error}
          onRetry={() => void latest.refetch()}
        />
      ) : report ? (
        <div
          className="flex flex-col gap-4 transition-opacity aria-busy:opacity-60"
          aria-busy={run.isPending}
        >
          <Summary report={report} />
          <Tabs
            value={filter}
            onValueChange={(value) => {
              setFilter(value as "all" | "attention");
            }}
          >
            <TabsList>
              <TabsTrigger value="all">All checks</TabsTrigger>
              <TabsTrigger value="attention">
                {STATUS_META.warn.label}
                <span className="text-muted-foreground tabular-nums">
                  {attentionCount}
                </span>
              </TabsTrigger>
            </TabsList>
          </Tabs>
          <ReportView report={report} onlyAttention={filter === "attention"} />
        </div>
      ) : (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <PlugZapIcon />
            </EmptyMedia>
            <EmptyTitle>The check has not run yet</EmptyTitle>
            <EmptyDescription>
              It takes a few seconds and changes nothing in Jira or GitLab.
              Repositories and Jira Sources you add under Settings are checked
              one by one.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button onClick={start} disabled={run.isPending}>
              {run.isPending ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <PlayIcon data-icon="inline-start" />
              )}
              {run.isPending ? "Checking…" : "Run the check"}
            </Button>
          </EmptyContent>
        </Empty>
      )}
    </Page>
  );
}

export const Route = createFileRoute("/connection-check")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(latestConnectionCheckQueryOptions()),
  component: ConnectionCheckPage,
});
