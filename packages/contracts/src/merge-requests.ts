import { z } from "zod";

import { idSchema, timestampSchema } from "./common";
import { issueDirectorySchema } from "./issues";
import { freshnessSchema } from "./refresh";

export const personRefSchema = z.object({
  username: z.string(),
  name: z.string(),
});
export type PersonRef = z.infer<typeof personRefSchema>;

export const mergeRequestSchema = z.object({
  id: z.number().int(),
  iid: z.number().int(),
  gitlabProjectId: z.number().int(),
  repositoryId: idSchema,
  repositoryName: z.string(),
  projectId: idSchema,
  projectName: z.string(),
  /** e.g. "atlas/backend!318". */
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
  comments: z.number().int(),
  createdAt: timestampSchema,
  updatedAt: timestampSchema,
  mergedAt: timestampSchema.nullable(),
  issueKeys: z.array(z.string()),
  /** True when it merges one Environment branch into another. */
  isPromotion: z.boolean(),
  /** No activity for longer than the stale threshold. Open ones only. */
  stale: z.boolean(),
});
export type MergeRequest = z.infer<typeof mergeRequestSchema>;

export const mergeRequestsViewSchema = z.object({
  open: z.array(mergeRequestSchema),
  /** Merged within the last weeks, newest first. */
  merged: z.array(mergeRequestSchema),
  staleAfterDays: z.number().int(),
  issues: issueDirectorySchema,
  freshness: z.array(freshnessSchema),
});
export type MergeRequestsView = z.infer<typeof mergeRequestsViewSchema>;
