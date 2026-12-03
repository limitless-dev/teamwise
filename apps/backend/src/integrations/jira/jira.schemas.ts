import { z } from "zod";

// Shapes of the Jira Server / Data Center REST responses teamwise reads.
// Only the fields teamwise uses are listed, and anything Jira may leave out
// is optional, so a field teamwise does not need can never fail a call.

export const jiraServerInfoSchema = z.object({
  version: z.string(),
  deploymentType: z.string().nullish(),
  serverTitle: z.string().nullish(),
  baseUrl: z.string().nullish(),
});
export type JiraServerInfo = z.infer<typeof jiraServerInfoSchema>;

export const jiraUserSchema = z.object({
  /** The username used in mentions and JQL. */
  name: z.string(),
  /** The immutable user key, e.g. "JIRAUSER10100". */
  key: z.string().nullish(),
  displayName: z.string(),
  emailAddress: z.string().nullish(),
  avatarUrls: z.record(z.string(), z.string()).nullish(),
});
export type JiraUser = z.infer<typeof jiraUserSchema>;

const jiraUserRefSchema = z.object({
  name: z.string().nullish(),
  key: z.string().nullish(),
  displayName: z.string().nullish(),
});

export const jiraChangelogSchema = z.object({
  histories: z.array(
    z.object({
      id: z.string(),
      created: z.string(),
      author: jiraUserRefSchema.nullish(),
      // Loose, because an item names its new value "toString", which is
      // read by hand rather than declared as a property.
      items: z.array(z.looseObject({ field: z.string() })),
    })
  ),
});
export type JiraChangelog = z.infer<typeof jiraChangelogSchema>;

/** The fields teamwise asks for when it reads issues in bulk. */
export const JIRA_ISSUE_FIELDS = [
  "summary",
  "status",
  "updated",
  "created",
  "issuetype",
  "assignee",
  "priority",
  "duedate",
  "labels",
  "fixVersions",
] as const;

export const jiraIssueSchema = z.object({
  id: z.string(),
  key: z.string(),
  // Loose, so custom fields (story points, flagged) asked for by ID survive.
  fields: z.looseObject({
    summary: z.string().nullish(),
    updated: z.string().nullish(),
    created: z.string().nullish(),
    status: z
      .object({
        name: z.string(),
        /** key is "new", "indeterminate" or "done". */
        statusCategory: z.object({ key: z.string() }).nullish(),
      })
      .nullish(),
    issuetype: z.object({ name: z.string() }).nullish(),
    assignee: jiraUserRefSchema.nullish(),
    priority: z.object({ name: z.string() }).nullish(),
    duedate: z.string().nullish(),
    labels: z.array(z.string()).nullish(),
    fixVersions: z
      .array(z.object({ id: z.string().nullish(), name: z.string() }))
      .nullish(),
  }),
  changelog: jiraChangelogSchema.nullish(),
});
export type JiraIssue = z.infer<typeof jiraIssueSchema>;

export const jiraSearchSchema = z.object({
  startAt: z.number(),
  maxResults: z.number(),
  total: z.number(),
  issues: z.array(jiraIssueSchema),
});
export type JiraSearch = z.infer<typeof jiraSearchSchema>;

export const jiraProjectSchema = z.object({
  id: z.string(),
  key: z.string(),
  name: z.string(),
});
export type JiraProject = z.infer<typeof jiraProjectSchema>;

export const jiraProjectListSchema = z.array(jiraProjectSchema);

export const jiraVersionSchema = z.object({
  id: z.string(),
  name: z.string(),
  released: z.boolean().nullish(),
  archived: z.boolean().nullish(),
  releaseDate: z.string().nullish(),
});
export const jiraVersionListSchema = z.array(jiraVersionSchema);
export type JiraVersion = z.infer<typeof jiraVersionSchema>;

export const jiraCommentPageSchema = z.object({
  total: z.number(),
  comments: z.array(
    z.object({
      id: z.string(),
      body: z.string(),
      created: z.string(),
      updated: z.string().nullish(),
      author: jiraUserRefSchema.nullish(),
    })
  ),
});
export type JiraCommentPage = z.infer<typeof jiraCommentPageSchema>;

// ── Jira Software (agile) ───────────────────────────────────────────────────

export const jiraBoardSchema = z.object({
  id: z.number(),
  name: z.string(),
  type: z.string(),
});
export type JiraBoard = z.infer<typeof jiraBoardSchema>;

/** Agile lists are paged; `total` may be absent. */
const agilePage = <T extends z.ZodType>(item: T) =>
  z.object({
    startAt: z.number().nullish(),
    maxResults: z.number().nullish(),
    total: z.number().nullish(),
    isLast: z.boolean().nullish(),
    values: z.array(item),
  });

export const jiraBoardPageSchema = agilePage(jiraBoardSchema);
export type JiraBoardPage = z.infer<typeof jiraBoardPageSchema>;

export const jiraSprintSchema = z.object({
  id: z.number(),
  name: z.string(),
  state: z.string(),
  startDate: z.string().nullish(),
  endDate: z.string().nullish(),
  completeDate: z.string().nullish(),
  goal: z.string().nullish(),
});
export type JiraSprint = z.infer<typeof jiraSprintSchema>;

export const jiraSprintPageSchema = agilePage(jiraSprintSchema);
export type JiraSprintPage = z.infer<typeof jiraSprintPageSchema>;

// ── Fields, transitions and writes ──────────────────────────────────────────

export const jiraFieldListSchema = z.array(
  z.object({
    id: z.string(),
    name: z.string(),
    custom: z.boolean().nullish(),
  })
);
export type JiraFieldList = z.infer<typeof jiraFieldListSchema>;

export const jiraTransitionsSchema = z.object({
  transitions: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      to: z.object({ name: z.string() }).nullish(),
    })
  ),
});
export type JiraTransitions = z.infer<typeof jiraTransitionsSchema>;

export const jiraCreatedCommentSchema = z.object({ id: z.string() });

/** A write that Jira answers with 204 and no body. */
export const jiraNoContentSchema = z.null();
