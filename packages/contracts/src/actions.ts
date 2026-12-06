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

export const issueKeySchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z][A-Z0-9_]*-\d+$/, "Not a Jira issue key");

/** How many issues one bulk change may name. */
export const JIRA_BULK_LIMIT = 100;

const issueKeysSchema = z
  .array(issueKeySchema)
  .min(1, "Choose at least one issue")
  .max(JIRA_BULK_LIMIT, `At most ${JIRA_BULK_LIMIT} issues at a time`);

/** Who an issue goes to: a Member, the token's own user, or nobody. */
export const assigneeChoiceSchema = z.discriminatedUnion("who", [
  z.object({ who: z.literal("member"), memberId: idSchema }),
  z.object({ who: z.literal("me") }),
  z.object({ who: z.literal("nobody") }),
]);
export type AssigneeChoice = z.infer<typeof assigneeChoiceSchema>;

/** One change made to several Jira issues on a single confirmation. */
export const jiraBulkChangeSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("assign"), to: assigneeChoiceSchema }),
  z.object({
    type: z.literal("assign_each"),
    /**
     * The issues shared out between people, as when a story goes to one
     * and its Sub-tasks to others. Each share goes to one person.
     */
    shares: z
      .array(z.object({ to: assigneeChoiceSchema, issueKeys: issueKeysSchema }))
      .min(1)
      .max(JIRA_BULK_LIMIT),
  }),
  z.object({ type: z.literal("assign_qa"), to: assigneeChoiceSchema }),
  z.object({
    type: z.literal("transition"),
    /** Each issue takes whichever of its own transitions leads here. */
    toStatus: z.string().min(1, "Choose a status"),
  }),
  z.object({
    type: z.literal("move"),
    /** Null moves the issues to the Backlog. */
    sprintId: z.number().int().nullable(),
    /** The sprint's name, for the record of what was sent. */
    sprintName: z.string().nullable(),
  }),
  z.object({
    type: z.literal("comment"),
    body: commentBody,
    /** Starts each comment with a mention of that issue's assignee. */
    mentionAssignee: z.boolean().default(false),
  }),
]);
export type JiraBulkChange = z.infer<typeof jiraBulkChangeSchema>;

export const jiraBulkInputSchema = z.object({
  issueKeys: issueKeysSchema,
  change: jiraBulkChangeSchema,
});
export type JiraBulkInput = z.infer<typeof jiraBulkInputSchema>;

/** How a bulk change went, issue by issue. One failure does not stop the rest. */
export const jiraBulkResultSchema = z.object({
  results: z.array(
    z.object({
      issueKey: z.string(),
      succeeded: z.boolean(),
      /** What was done, or what was meant to be. */
      summary: z.string(),
      error: z.string().nullable(),
    })
  ),
});
export type JiraBulkResult = z.infer<typeof jiraBulkResultSchema>;

export const jiraBulkOptionsInputSchema = z.object({
  issueKeys: issueKeysSchema,
});
export type JiraBulkOptionsInput = z.infer<typeof jiraBulkOptionsInputSchema>;

/** What can be done to one Jira issue right now, read just before acting. */
export const jiraIssueOptionsSchema = z.object({
  key: z.string(),
  summary: z.string(),
  status: z.string().nullable(),
  assignee: z.string().nullable(),
  /** The assignee's Jira username, which a mention is written with. */
  assigneeUsername: z.string().nullable().default(null),
  url: z.string(),
  transitions: z.array(
    z.object({ id: z.string(), name: z.string(), toStatus: z.string() })
  ),
});
export type JiraIssueOptions = z.infer<typeof jiraIssueOptionsSchema>;

/** Several issues as they are in Jira right now, in the order asked for. */
export const jiraBulkOptionsSchema = z.object({
  issues: z.array(jiraIssueOptionsSchema),
});
export type JiraBulkOptions = z.infer<typeof jiraBulkOptionsSchema>;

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
