import type {
  ConnectionCheckReport,
  ConnectionCheckResult,
} from "@teamwise/contracts";

import { SYSTEM_LABELS, SYSTEM_ORDER } from "./status-meta";

const MARK = {
  pass: "PASS",
  warn: "WARN",
  fail: "FAIL",
  skipped: "SKIP",
} as const;

function describe(result: ConnectionCheckResult): Array<string> {
  const subject = result.subject ? ` [${result.subject.projectName}]` : "";
  const lines = [
    `${MARK[result.status]}  ${result.label}${subject}: ${result.summary}`,
  ];
  if (result.status === "pass") return lines;
  if (result.endpoint) {
    lines.push(
      `      called: ${result.endpoint}${result.httpStatus ? ` -> HTTP ${result.httpStatus}` : ""}`
    );
  }
  if (result.failureKind) lines.push(`      reason: ${result.failureKind}`);
  if (result.detail) lines.push(`      detail: ${result.detail}`);
  if (result.hint) lines.push(`      hint:   ${result.hint}`);
  return lines;
}

/**
 * The report as plain text, for pasting into a chat or an issue. It carries
 * no base URLs and no credentials: only paths, statuses and messages.
 */
export function reportAsText(report: ConnectionCheckReport): string {
  const { pass, warn, fail, skipped } = report.totals;
  const lines = [
    `Teamwise connection check (${report.mode} mode), ${report.startedAt}`,
    `${pass} passed, ${warn} need attention, ${fail} failed, ${skipped} skipped`,
  ];
  for (const system of SYSTEM_ORDER) {
    const results = report.results.filter((result) => result.system === system);
    if (results.length === 0) continue;
    lines.push("", `== ${SYSTEM_LABELS[system]} ==`);
    for (const result of results) lines.push(...describe(result));
  }
  return lines.join("\n");
}
