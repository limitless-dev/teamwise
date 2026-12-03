import { z } from "zod";

import { integrationModeSchema } from "./app-info";
import { timestampSchema } from "./common";

/**
 * pass: answered as expected. warn: usable, but something needs attention.
 * fail: not usable. skipped: could not be attempted (says why).
 */
export const checkStatusSchema = z.enum(["pass", "warn", "fail", "skipped"]);
export type CheckStatus = z.infer<typeof checkStatusSchema>;

export const checkSystemSchema = z.enum([
  "infrastructure",
  "jira",
  "gitlab",
  "llm",
]);
export type CheckSystem = z.infer<typeof checkSystemSchema>;

/** Why a call to an external system did not produce usable data. */
export const integrationFailureKindSchema = z.enum([
  "not_configured",
  "unreachable",
  "timeout",
  "tls",
  "unauthorized",
  "forbidden",
  "not_found",
  "rate_limited",
  "server_error",
  "unexpected_status",
  "unexpected_shape",
]);
export type IntegrationFailureKind = z.infer<
  typeof integrationFailureKindSchema
>;

export const connectionCheckResultSchema = z.object({
  /** Stable identifier, e.g. "gitlab.todos" or "gitlab.repository.<id>.compare". */
  id: z.string(),
  system: checkSystemSchema,
  /** What was tested, in plain words. */
  label: z.string(),
  /** Which later feature depends on this, in plain words. */
  neededFor: z.string(),
  status: checkStatusSchema,
  /** One line: what was found. */
  summary: z.string(),
  /** Longer evidence: the problem fields of an unexpected shape, an error body. */
  detail: z.string().nullable(),
  /** What to do about a warn or fail. */
  hint: z.string().nullable(),
  failureKind: integrationFailureKindSchema.nullable(),
  /** Method and path that was called, without the host or any credentials. */
  endpoint: z.string().nullable(),
  httpStatus: z.number().int().nullable(),
  durationMs: z.number().int().nonnegative(),
  /** The configured Repository or Jira Source this check is about, if any. */
  subject: z
    .object({
      type: z.enum(["repository", "jiraSource"]),
      id: z.string(),
      name: z.string(),
      projectName: z.string(),
    })
    .nullable(),
});
export type ConnectionCheckResult = z.infer<typeof connectionCheckResultSchema>;

export const connectionCheckReportSchema = z.object({
  id: z.string(),
  mode: integrationModeSchema,
  startedAt: timestampSchema,
  finishedAt: timestampSchema,
  totals: z.object({
    pass: z.number().int(),
    warn: z.number().int(),
    fail: z.number().int(),
    skipped: z.number().int(),
  }),
  results: z.array(connectionCheckResultSchema),
});
export type ConnectionCheckReport = z.infer<typeof connectionCheckReportSchema>;
