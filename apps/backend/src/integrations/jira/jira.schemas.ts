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
  /** Addresses of the avatar by size, keyed "48x48", "32x32" and so on. */
  avatarUrls: z.record(z.string(), z.string()).nullish(),
  /** False for someone whose account was switched off. */
  active: z.boolean().nullish(),
});
export type JiraUser = z.infer<typeof jiraUserSchema>;

/** A user search answers with a plain list, not a page. */
export const jiraUserListSchema = z.array(jiraUserSchema);

/**
 * The largest avatar of their own that Jira has for a user. Jira gives
 * everyone an avatar, a grey built-in one until they choose their own, and
 * the address of a chosen one names its owner (`ownerId`). A built-in one
 * says nothing about the person, so it counts as none and initials are shown.
 */
export function jiraAvatarUrl(user: Pick<JiraUser, "avatarUrls">) {
  const largest = Object.entries(user.avatarUrls ?? {})
    .map(([size, url]) => ({ pixels: Number.parseInt(size, 10) || 0, url }))
    .sort((a, b) => b.pixels - a.pixels)[0];
  return largest && /[?&]ownerId=/.test(largest.url) ? largest.url : null;
}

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

/**
 * What a list of work also asks for: where each issue sits among others.
 * Left out of the other reads, which have no use for it.
 */
export const JIRA_WORK_FIELDS = [
  ...JIRA_ISSUE_FIELDS,
  "parent",
  "subtasks",
  "issuelinks",
] as const;

/**
 * What is asked of an issue of a sprint that has closed, or of one resolved
 * a while ago: who holds it and whether it was finished. Story points are
 * added by whoever knows their field.
 */
export const JIRA_PAST_FIELDS = [
  "summary",
  "status",
  "issuetype",
  "assignee",
  "parent",
  "created",
  "resolutiondate",
] as const;

/** An issue as Jira names it inside another: its parent, a Sub-task, a link. */
const jiraIssueRefSchema = z.object({
  key: z.string(),
  fields: z
    .object({
      summary: z.string().nullish(),
      status: z
        .object({
          name: z.string(),
          statusCategory: z.object({ key: z.string() }).nullish(),
        })
        .nullish(),
      issuetype: z.object({ name: z.string() }).nullish(),
    })
    .nullish(),
});
export type JiraIssueRef = z.infer<typeof jiraIssueRefSchema>;

export const jiraIssueSchema = z.object({
  id: z.string(),
  key: z.string(),
  // Loose, so custom fields (story points, flagged, QA) asked for by ID survive.
  fields: z.looseObject({
    summary: z.string().nullish(),
    updated: z.string().nullish(),
    created: z.string().nullish(),
    /** When a resolution was set. Absent unless asked for, or unresolved. */
    resolutiondate: z.string().nullish(),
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
    /** Present on a Sub-task. */
    parent: jiraIssueRefSchema.nullish(),
    subtasks: z.array(jiraIssueRefSchema).nullish(),
    /** A link names the issue at its other end as inward or as outward. */
    issuelinks: z
      .array(
        z.object({
          type: z
            .object({
              name: z.string().nullish(),
              inward: z.string().nullish(),
              outward: z.string().nullish(),
            })
            .nullish(),
          inwardIssue: jiraIssueRefSchema.nullish(),
          outwardIssue: jiraIssueRefSchema.nullish(),
        })
      )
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
  /** The kinds of issue the project takes. Only one project read alone lists them. */
  issueTypes: z
    .array(z.object({ name: z.string(), subtask: z.boolean().nullish() }))
    .nullish(),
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
    /**
     * What the field holds: "user", or "array" of `items` "user". `custom`
     * names the kind of a custom field, which a rename leaves as it is.
     */
    schema: z
      .object({
        type: z.string().nullish(),
        items: z.string().nullish(),
        custom: z.string().nullish(),
      })
      .nullish(),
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

export const jiraCreatedIssueSchema = z.object({
  id: z.string(),
  key: z.string(),
});

/** What the token's user may do, by Jira's permission name. */
export const jiraPermissionsSchema = z.object({
  permissions: z.record(z.string(), z.object({ havePermission: z.boolean() })),
});

/** A write that Jira answers with 204 and no body. */
export const jiraNoContentSchema = z.null();
