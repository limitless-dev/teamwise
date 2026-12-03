import { z } from "zod";

import { idSchema, timestampSchema } from "./common";

const commentBody = z
  .string()
  .trim()
  .min(1, "Write the comment first")
  .max(10_000);

export const jiraCommentInputSchema = z.object({ body: commentBody });
export type JiraCommentInput = z.infer<typeof jiraCommentInputSchema>;

export const jiraTransitionInputSchema = z.object({
  transitionId: z.string().min(1, "Choose a status"),
  /** The status the transition leads to, for the record of what was sent. */
  toStatus: z.string().min(1),
});
export type JiraTransitionInput = z.infer<typeof jiraTransitionInputSchema>;

export const jiraAssignInputSchema = z.object({
  /** Null leaves the issue unassigned. */
  memberId: idSchema.nullable(),
});
export type JiraAssignInput = z.infer<typeof jiraAssignInputSchema>;

/** What can be done to one Jira issue right now, read just before acting. */
export const jiraIssueOptionsSchema = z.object({
  key: z.string(),
  summary: z.string(),
  status: z.string().nullable(),
  assignee: z.string().nullable(),
  url: z.string(),
  transitions: z.array(
    z.object({ id: z.string(), name: z.string(), toStatus: z.string() })
  ),
});
export type JiraIssueOptions = z.infer<typeof jiraIssueOptionsSchema>;

export const mergeRequestCommentInputSchema = z.object({ body: commentBody });
export type MergeRequestCommentInput = z.infer<
  typeof mergeRequestCommentInputSchema
>;

/** What can be done to one Merge Request right now. */
export const mergeRequestOptionsSchema = z.object({
  reference: z.string(),
  title: z.string(),
  url: z.string(),
  state: z.string(),
  draft: z.boolean(),
  hasConflicts: z.boolean(),
  /** Status of the newest pipeline on its source branch, when there is one. */
  pipelineStatus: z.string().nullable(),
  approvedBy: z.array(z.string()),
  approvedByMe: z.boolean(),
  /** False when the token lacks the scope GitLab asks for to write. */
  canWrite: z.boolean(),
});
export type MergeRequestOptions = z.infer<typeof mergeRequestOptionsSchema>;

/** One write teamwise sent, kept as a record. */
export const actionLogEntrySchema = z.object({
  id: idSchema,
  system: z.enum(["jira", "gitlab"]),
  action: z.string(),
  target: z.string(),
  summary: z.string(),
  succeeded: z.boolean(),
  error: z.string().nullable(),
  createdAt: timestampSchema,
});
export type ActionLogEntry = z.infer<typeof actionLogEntrySchema>;

export const actionResultSchema = z.object({ entry: actionLogEntrySchema });
export type ActionResult = z.infer<typeof actionResultSchema>;
