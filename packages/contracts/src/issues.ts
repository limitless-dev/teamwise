import { z } from "zod";

/** todo, in_progress and done mirror Jira's three status categories. */
export const statusCategorySchema = z.enum(["todo", "in_progress", "done"]);
export type StatusCategory = z.infer<typeof statusCategorySchema>;

/** A Jira issue as teamwise shows it wherever its key turns up. */
export const issueRefSchema = z.object({
  key: z.string(),
  summary: z.string(),
  type: z.string().nullable(),
  status: z.string().nullable(),
  statusCategory: statusCategorySchema.nullable(),
  /** The assignee's name. Null when nobody holds it, or only a Placeholder. */
  assignee: z.string().nullable(),
  /** The Jira username of whoever Jira names, which tells a Placeholder. */
  assigneeUsername: z.string().nullable().default(null),
  url: z.string(),
});
export type IssueRef = z.infer<typeof issueRefSchema>;

/** Issue details by key, for the keys found in commits and Merge Requests. */
export const issueDirectorySchema = z.record(z.string(), issueRefSchema);
export type IssueDirectory = z.infer<typeof issueDirectorySchema>;

/** Something a write action can be aimed at. */
export const actionTargetSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("jira_issue"), issueKey: z.string() }),
  z.object({
    type: z.literal("merge_request"),
    /** GitLab's numeric ID of the Repository. */
    gitlabProjectId: z.number().int(),
    iid: z.number().int(),
    /** For display, e.g. "atlas/backend!318". */
    reference: z.string(),
  }),
]);
export type ActionTarget = z.infer<typeof actionTargetSchema>;
