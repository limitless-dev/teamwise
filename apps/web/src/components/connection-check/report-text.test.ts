import { describe, expect, it } from "vitest";

import type {
  ConnectionCheckReport,
  ConnectionCheckResult,
} from "@teamwise/contracts";

import { reportAsText } from "./report-text";

const result = (
  overrides: Partial<ConnectionCheckResult> & Pick<ConnectionCheckResult, "id">
): ConnectionCheckResult => ({
  system: "gitlab",
  label: "Sign in to GitLab",
  neededFor: "Everything read from GitLab.",
  status: "pass",
  summary: "Signed in as Sam.",
  detail: null,
  hint: null,
  failureKind: null,
  endpoint: "GET /api/v4/user",
  httpStatus: 200,
  durationMs: 12,
  subject: null,
  ...overrides,
});

const report: ConnectionCheckReport = {
  id: "r1",
  mode: "live",
  startedAt: "2026-12-02T12:00:00.000Z",
  finishedAt: "2026-12-02T12:00:02.000Z",
  totals: { pass: 1, warn: 0, fail: 1, skipped: 1 },
  results: [
    result({ id: "gitlab.auth" }),
    result({
      id: "gitlab.repository.x.vulnerabilities",
      label: "backend: vulnerability report",
      status: "fail",
      summary: "GitLab refused this request.",
      failureKind: "forbidden",
      endpoint: "POST /api/graphql",
      httpStatus: 403,
      detail: "403 Forbidden",
      hint: "Your role in the repository is too low.",
      subject: {
        type: "repository",
        id: "x",
        name: "backend",
        projectName: "Atlas",
      },
    }),
    result({
      id: "llm.models",
      system: "llm",
      label: "List the LLM gateway's models",
      status: "skipped",
      summary: "AI is off.",
      endpoint: null,
      httpStatus: null,
    }),
  ],
};

describe("reportAsText", () => {
  const text = reportAsText(report);

  it("leads with the mode and the totals", () => {
    expect(text.split("\n").slice(0, 2)).toEqual([
      "Teamwise connection check (live mode), 2026-12-02T12:00:00.000Z",
      "1 passed, 0 need attention, 1 failed, 1 skipped",
    ]);
  });

  it("keeps a passing check to one line", () => {
    expect(text).toContain("PASS  Sign in to GitLab: Signed in as Sam.");
    expect(text).not.toContain("called: GET /api/v4/user");
  });

  it("gives a failing check its request, reason, evidence and hint", () => {
    expect(text).toContain(
      [
        "FAIL  backend: vulnerability report [Atlas]: GitLab refused this request.",
        "      called: POST /api/graphql -> HTTP 403",
        "      reason: forbidden",
        "      detail: 403 Forbidden",
        "      hint:   Your role in the repository is too low.",
      ].join("\n")
    );
  });

  it("groups by system and leaves out systems with no checks", () => {
    expect(text).toContain("== GitLab ==");
    expect(text).toContain("== LLM gateway ==");
    expect(text).not.toContain("== Jira ==");
  });
});
