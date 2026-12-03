import { Fragment } from "react";

import type {
  CheckSystem,
  ConnectionCheckReport,
  ConnectionCheckResult,
} from "@teamwise/contracts";
import { Card, CardContent, CardHeader, CardTitle } from "@teamwise/ui";

import { plural } from "@/lib/format";

import { ResultRow } from "./result-row";
import { StatusIcon } from "./status";
import { STATUS_ORDER, SYSTEM_LABELS, SYSTEM_ORDER } from "./status-meta";

type Section = {
  heading: string | null;
  results: Array<ConnectionCheckResult>;
};

/**
 * System-wide checks first, then one group per configured Repository or
 * Jira Source, in the order the backend ran them.
 */
function sections(results: Array<ConnectionCheckResult>): Array<Section> {
  const general: Section = { heading: null, results: [] };
  const bySubject = new Map<string, Section>();
  for (const result of results) {
    if (!result.subject) {
      general.results.push(result);
      continue;
    }
    const key = `${result.subject.type}:${result.subject.id}`;
    const section = bySubject.get(key) ?? {
      heading: `${result.subject.projectName} / ${result.subject.name}`,
      results: [],
    };
    section.results.push(result);
    bySubject.set(key, section);
  }
  return [general, ...bySubject.values()].filter(
    (section) => section.results.length > 0
  );
}

function SystemTally({ results }: { results: Array<ConnectionCheckResult> }) {
  return (
    <div className="text-muted-foreground flex items-center gap-3 text-sm font-normal">
      {STATUS_ORDER.map((status) => {
        const count = results.filter(
          (result) => result.status === status
        ).length;
        if (count === 0) return null;
        return (
          <span key={status} className="flex items-center gap-1 tabular-nums">
            <StatusIcon status={status} className="size-3.5" />
            {count}
          </span>
        );
      })}
    </div>
  );
}

function SystemCard({
  system,
  results,
}: {
  system: CheckSystem;
  results: Array<ConnectionCheckResult>;
}) {
  return (
    <Card className="gap-2">
      <CardHeader className="flex flex-row items-center justify-between gap-4">
        <CardTitle>{SYSTEM_LABELS[system]}</CardTitle>
        <SystemTally results={results} />
      </CardHeader>
      <CardContent className="px-3">
        {sections(results).map((section) => (
          <Fragment key={section.heading ?? "general"}>
            {section.heading ? (
              <h3 className="text-muted-foreground mt-4 mb-1 px-3 text-xs font-medium tracking-wide uppercase">
                {section.heading}
              </h3>
            ) : null}
            {section.results.map((result) => (
              <ResultRow key={result.id} result={result} />
            ))}
          </Fragment>
        ))}
      </CardContent>
    </Card>
  );
}

export function ReportView({
  report,
  onlyAttention,
}: {
  report: ConnectionCheckReport;
  onlyAttention: boolean;
}) {
  const visible = onlyAttention
    ? report.results.filter(
        (result) => result.status === "warn" || result.status === "fail"
      )
    : report.results;

  if (visible.length === 0) {
    return (
      <p className="text-muted-foreground rounded-md border border-dashed p-8 text-center text-sm">
        Nothing needs attention: all {plural(report.results.length, "check")}{" "}
        passed or were skipped.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {SYSTEM_ORDER.map((system) => {
        const results = visible.filter((result) => result.system === system);
        return results.length > 0 ? (
          <SystemCard key={system} system={system} results={results} />
        ) : null;
      })}
    </div>
  );
}
