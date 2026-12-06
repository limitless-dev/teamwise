import { z } from "zod";

import { idSchema, timestampSchema } from "./common";
import { excludedRepositorySchema } from "./projects";
import { freshnessSchema } from "./refresh";

export const severitySchema = z.enum([
  "critical",
  "high",
  "medium",
  "low",
  "other",
]);
export type Severity = z.infer<typeof severitySchema>;

/** open: detected or confirmed, so still to deal with. */
export const vulnerabilityStateSchema = z.enum([
  "open",
  "resolved",
  "dismissed",
]);
export type VulnerabilityState = z.infer<typeof vulnerabilityStateSchema>;

export const vulnerabilitySchema = z.object({
  id: z.string(),
  title: z.string(),
  severity: severitySchema,
  state: vulnerabilityStateSchema,
  /** The dependency at fault, when GitLab names it. */
  dependency: z.string().nullable(),
  version: z.string().nullable(),
  detectedAt: timestampSchema.nullable(),
  resolvedAt: timestampSchema.nullable(),
  url: z.string().nullable(),
});
export type Vulnerability = z.infer<typeof vulnerabilitySchema>;

const severityCountsSchema = z.object({
  critical: z.number().int(),
  high: z.number().int(),
  medium: z.number().int(),
  low: z.number().int(),
  other: z.number().int(),
});
export type SeverityCounts = z.infer<typeof severityCountsSchema>;

export const packageVulnerabilitiesSchema = z.object({
  /** The Package's manifest file, e.g. "services/realtime/package.json". */
  manifest: z.string(),
  open: severityCountsSchema,
  resolved: z.number().int(),
  dismissed: z.number().int(),
  vulnerabilities: z.array(vulnerabilitySchema),
});
export type PackageVulnerabilities = z.infer<
  typeof packageVulnerabilitiesSchema
>;

export const repositoryVulnerabilitiesSchema = z.object({
  /** Which GitLab API answered. Null when none did. */
  source: z.enum(["graphql", "graphql_basic", "rest"]).nullable(),
  packages: z.array(packageVulnerabilitiesSchema),
  open: severityCountsSchema,
  resolved: z.number().int(),
  dismissed: z.number().int(),
  /** True when GitLab had more than teamwise read. */
  truncated: z.boolean(),
  problem: z.string().nullable(),
});
export type RepositoryVulnerabilities = z.infer<
  typeof repositoryVulnerabilitiesSchema
>;

export const vulnerabilitiesViewSchema = z.object({
  projects: z.array(
    z.object({
      projectId: idSchema,
      projectName: z.string(),
      repositories: z.array(
        z.object({
          repositoryId: idSchema,
          /** Its Title, or GitLab's name when the lead gave it none. */
          name: z.string(),
          /** Whether `name` is a Title the lead gave. */
          titled: z.boolean(),
          gitlabPath: z.string(),
          webUrl: z.string().nullable(),
          /** Null: not collected yet. */
          vulnerabilities: repositoryVulnerabilitiesSchema.nullable(),
        })
      ),
    })
  ),
  /** Repositories the lead Excluded from vulnerabilities. */
  excluded: z.array(excludedRepositorySchema),
  freshness: z.array(freshnessSchema),
});
export type VulnerabilitiesView = z.infer<typeof vulnerabilitiesViewSchema>;
