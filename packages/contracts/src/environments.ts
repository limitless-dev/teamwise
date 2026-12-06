import { z } from "zod";

import { idSchema, timestampSchema } from "./common";
import { issueDirectorySchema } from "./issues";
import { excludedRepositorySchema } from "./projects";
import { freshnessSchema } from "./refresh";

export const commitRefSchema = z.object({
  sha: z.string(),
  shortSha: z.string(),
  title: z.string(),
  author: z.string().nullable(),
  at: timestampSchema.nullable(),
  /** True for a merge commit, which carries no change of its own. */
  isMerge: z.boolean(),
  /** Jira issue keys found in the commit message. */
  issueKeys: z.array(z.string()),
});
export type CommitRef = z.infer<typeof commitRefSchema>;

/**
 * What the latest pipeline on a branch said. This is a pipeline result, not
 * proof of what is deployed.
 */
export const pipelineStateSchema = z.object({
  id: z.number().int(),
  /** GitLab's own status: success, failed, running, canceled, and so on. */
  status: z.string(),
  url: z.string().nullable(),
  at: timestampSchema.nullable(),
});
export type PipelineState = z.infer<typeof pipelineStateSchema>;

export const environmentStateSchema = z.object({
  environmentId: idSchema,
  name: z.string(),
  branch: z.string(),
  isProduction: z.boolean(),
  /** False when GitLab has no such branch. */
  branchExists: z.boolean(),
  head: commitRefSchema.nullable(),
  pipeline: pipelineStateSchema.nullable(),
});
export type EnvironmentState = z.infer<typeof environmentStateSchema>;

/** The commits one Environment has that the other lacks. */
export const gapSideSchema = z.object({
  /** Commits that carry a change (merge commits are left out). */
  count: z.number().int(),
  mergeCount: z.number().int(),
  /**
   * Commits left out because a squashed merge between the two branches
   * already put their changes on the other side.
   */
  squashedCount: z.number().int().default(0),
  /** Newest first. Capped; `count` is the full number. */
  commits: z.array(commitRefSchema),
  /** When the oldest of these commits was made: how long it has waited. */
  oldestAt: timestampSchema.nullable(),
  issueKeys: z.array(z.string()),
});
export type GapSide = z.infer<typeof gapSideSchema>;

export const gapSchema = z.object({
  deploymentPathId: idSchema,
  sourceEnvironmentId: idSchema,
  targetEnvironmentId: idSchema,
  /** In the source, not yet in the target: what a Deployment would move. */
  ahead: gapSideSchema.nullable(),
  /** In the target, not in the source: such as a hotfix never merged down. */
  behind: gapSideSchema.nullable(),
  /** Why the Gap could not be measured. Null when it could. */
  problem: z.string().nullable(),
});
export type Gap = z.infer<typeof gapSchema>;

export const repositoryEnvironmentsSchema = z.object({
  repositoryId: idSchema,
  /** Its Title, or GitLab's name when the lead gave it none. */
  name: z.string(),
  /** Whether `name` is a Title the lead gave. */
  titled: z.boolean(),
  gitlabPath: z.string(),
  webUrl: z.string().nullable(),
  environments: z.array(environmentStateSchema),
  gaps: z.array(gapSchema),
});
export type RepositoryEnvironments = z.infer<
  typeof repositoryEnvironmentsSchema
>;

export const environmentsViewSchema = z.object({
  projects: z.array(
    z.object({
      projectId: idSchema,
      projectName: z.string(),
      repositories: z.array(repositoryEnvironmentsSchema),
    })
  ),
  /** Repositories the lead Excluded from Environments. */
  excluded: z.array(excludedRepositorySchema),
  issues: issueDirectorySchema,
  freshness: z.array(freshnessSchema),
});
export type EnvironmentsView = z.infer<typeof environmentsViewSchema>;
