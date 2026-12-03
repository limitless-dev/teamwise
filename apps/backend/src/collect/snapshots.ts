import { z } from "zod";

import {
  attentionItemSchema,
  commitRefSchema,
  coverageSchema,
  gapSchema,
  issueDirectorySchema,
  jiraSourceWorkSchema,
  jiraVersionSchema,
  mergeRequestSchema,
  pipelineStateSchema,
  repositoryReleasesSchema,
  repositoryVulnerabilitiesSchema,
} from "@teamwise/contracts";

// What each collector stores. Views are assembled from these plus the
// current settings, so a threshold change shows without a new collection.

export const attentionSnapshotSchema = z.object({
  /** Personal items only; team items are derived when the view is built. */
  items: z.array(attentionItemSchema),
});
export type AttentionSnapshot = z.infer<typeof attentionSnapshotSchema>;

export const pipelinesSnapshotSchema = z.object({
  /** Keyed by Environment ID. Null: the branch has no pipeline. */
  byEnvironment: z.record(z.string(), pipelineStateSchema.nullable()),
});
export type PipelinesSnapshot = z.infer<typeof pipelinesSnapshotSchema>;

export const mergeRequestsSnapshotSchema = z.object({
  open: z.array(mergeRequestSchema),
  merged: z.array(mergeRequestSchema),
  issues: issueDirectorySchema,
});
export type MergeRequestsSnapshot = z.infer<typeof mergeRequestsSnapshotSchema>;

export const sprintsSnapshotSchema = z.object({
  projects: z.array(
    z.object({
      projectId: z.string(),
      sources: z.array(jiraSourceWorkSchema),
    })
  ),
});
export type SprintsSnapshot = z.infer<typeof sprintsSnapshotSchema>;

export const gapsSnapshotSchema = z.object({
  /** Keyed by Repository ID. */
  repositories: z.record(
    z.string(),
    z.object({
      /** Keyed by Environment ID. */
      heads: z.record(
        z.string(),
        z.object({
          branchExists: z.boolean(),
          head: commitRefSchema.nullable(),
        })
      ),
      gaps: z.array(gapSchema),
    })
  ),
  issues: issueDirectorySchema,
});
export type GapsSnapshot = z.infer<typeof gapsSnapshotSchema>;

export const releasesSnapshotSchema = z.object({
  /** Keyed by Repository ID. */
  repositories: z.record(z.string(), repositoryReleasesSchema),
  /** Jira fix versions, keyed by Project ID. */
  versions: z.record(z.string(), z.array(jiraVersionSchema)),
  issues: issueDirectorySchema,
});
export type ReleasesSnapshot = z.infer<typeof releasesSnapshotSchema>;

export const coverageSnapshotSchema = z.object({
  repositories: z.record(z.string(), coverageSchema),
});
export type CoverageSnapshot = z.infer<typeof coverageSnapshotSchema>;

export const vulnerabilitiesSnapshotSchema = z.object({
  repositories: z.record(z.string(), repositoryVulnerabilitiesSchema),
});
export type VulnerabilitiesSnapshot = z.infer<
  typeof vulnerabilitiesSnapshotSchema
>;
