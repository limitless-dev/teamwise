import { z } from "zod";

import { idSchema, timestampSchema } from "./common";
import { issueDirectorySchema } from "./issues";
import { excludedRepositorySchema } from "./projects";
import { freshnessSchema } from "./refresh";

export const personRefSchema = z.object({
  username: z.string(),
  name: z.string(),
});
export type PersonRef = z.infer<typeof personRefSchema>;

/** What the latest pipeline of a Merge Request's source branch said. */
export const mergeRequestPipelineSchema = z.object({
  /** GitLab's own status word: "success", "failed", "running", ... */
  status: z.string(),
  url: z.string().nullable(),
});
export type MergeRequestPipeline = z.infer<typeof mergeRequestPipelineSchema>;

/** Who approved a Merge Request, and how many approvals its rules still ask for. */
export const mergeRequestApprovalsSchema = z.object({
  approvedBy: z.array(personRefSchema),
  /** Null when GitLab did not say. */
  left: z.number().int().nullable(),
});
export type MergeRequestApprovals = z.infer<typeof mergeRequestApprovalsSchema>;

/**
 * What a merge of one Environment's branch into another is. The team's words:
 * a Deployment goes up the Deployment Paths (develop into test), a Merge down
 * comes back against them (test into develop).
 */
export const environmentMergeSchema = z.enum(["deployment", "merge_down"]);
export type EnvironmentMerge = z.infer<typeof environmentMergeSchema>;

export const mergeRequestSchema = z.object({
  id: z.number().int(),
  iid: z.number().int(),
  gitlabProjectId: z.number().int(),
  repositoryId: idSchema,
  /** The Repository's Title, or GitLab's name when the lead gave it none. */
  repositoryName: z.string(),
  projectId: idSchema,
  projectName: z.string(),
  /** As GitLab writes it, e.g. "atlas/backend!318". */
  reference: z.string(),
  title: z.string(),
  url: z.string(),
  state: z.enum(["opened", "merged"]),
  author: personRefSchema.nullable(),
  reviewers: z.array(personRefSchema),
  sourceBranch: z.string(),
  targetBranch: z.string(),
  draft: z.boolean(),
  hasConflicts: z.boolean(),
  /** The commit its source branch is at. Null when GitLab did not say. */
  headSha: z.string().nullable().default(null),
  /**
   * Read for open Merge Requests only. Null on a merged one, when the read
   * failed, and when the branch has no pipeline.
   */
  pipeline: mergeRequestPipelineSchema.nullable().default(null),
  /** Read for open Merge Requests only. Null when not read. */
  approvals: mergeRequestApprovalsSchema.nullable().default(null),
  comments: z.number().int(),
  createdAt: timestampSchema,
  updatedAt: timestampSchema,
  mergedAt: timestampSchema.nullable(),
  issueKeys: z.array(z.string()),
  /**
   * Set when it merges one Environment's branch into another: a Deployment
   * up the Deployment Paths, a Merge down against them. Null for every other
   * Merge Request, two Environments no path leads between included.
   */
  environmentMerge: environmentMergeSchema.nullable(),
  /** No activity for longer than the stale threshold. Open ones only. */
  stale: z.boolean(),
});
export type MergeRequest = z.infer<typeof mergeRequestSchema>;

export const mergeRequestsViewSchema = z.object({
  open: z.array(mergeRequestSchema),
  /** Merged within the last weeks, newest first. */
  merged: z.array(mergeRequestSchema),
  staleAfterDays: z.number().int(),
  /** Repositories the lead Excluded from Merge Requests. */
  excluded: z.array(excludedRepositorySchema),
  issues: issueDirectorySchema,
  freshness: z.array(freshnessSchema),
});
export type MergeRequestsView = z.infer<typeof mergeRequestsViewSchema>;

/** One comment a person left on a Merge Request. */
export const mergeRequestCommentSchema = z.object({
  id: z.number().int(),
  author: personRefSchema.nullable(),
  /** As written, in GitLab's Markdown. */
  body: z.string(),
  createdAt: timestampSchema,
});
export type MergeRequestComment = z.infer<typeof mergeRequestCommentSchema>;

/** A comment with the replies to it, the oldest first. */
export const mergeRequestThreadSchema = z.object({
  id: z.string(),
  /** The line of code it was left on. Null: it is about the whole change. */
  position: z
    .object({ path: z.string(), line: z.number().int().nullable() })
    .nullable(),
  /** Null when it is not something GitLab asks to be resolved. */
  resolved: z.boolean().nullable(),
  comments: z.array(mergeRequestCommentSchema).min(1),
});
export type MergeRequestThread = z.infer<typeof mergeRequestThreadSchema>;

/**
 * What people wrote on one Merge Request, read from GitLab when asked for.
 * What GitLab itself notes ("added 2 commits") is left out.
 */
export const mergeRequestCommentsSchema = z.object({
  threads: z.array(mergeRequestThreadSchema),
  /** True when GitLab holds more threads than were read. */
  more: z.boolean(),
});
export type MergeRequestComments = z.infer<typeof mergeRequestCommentsSchema>;
