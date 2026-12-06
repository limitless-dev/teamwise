import { z } from "zod";

import { idSchema, timestampSchema } from "./common";
import { issueDirectorySchema, statusCategorySchema } from "./issues";
import { excludedRepositorySchema } from "./projects";
import { freshnessSchema } from "./refresh";

export const releaseSchema = z.object({
  /** The tag's name. */
  tag: z.string(),
  at: timestampSchema.nullable(),
  sha: z.string().nullable(),
  url: z.string().nullable(),
  /** Commits since the Release before it. Null when not measured. */
  commitCount: z.number().int().nullable(),
  issueKeys: z.array(z.string()),
});
export type Release = z.infer<typeof releaseSchema>;

export const repositoryReleasesSchema = z.object({
  repositoryId: idSchema,
  /** Its Title, or GitLab's name when the lead gave it none. */
  name: z.string(),
  /** Whether `name` is a Title the lead gave. */
  titled: z.boolean().default(false),
  gitlabPath: z.string(),
  /** Branch of the production Environment. Null when none is marked. */
  productionBranch: z.string().nullable(),
  /** Newest first. */
  releases: z.array(releaseSchema),
  /**
   * GitLab has Releases older than the ones listed: teamwise reads the
   * newest of each Repository, so counts that reach further back fall short.
   */
  olderNotRead: z.boolean().default(false),
  /** On the production branch but not in any Release yet. */
  unreleased: z
    .object({
      count: z.number().int(),
      issueKeys: z.array(z.string()),
      oldestAt: timestampSchema.nullable(),
    })
    .nullable(),
  problem: z.string().nullable(),
});
export type RepositoryReleases = z.infer<typeof repositoryReleasesSchema>;

/** A Jira fix version: Jira's own plan for what ships when. */
export const jiraVersionSchema = z.object({
  projectKey: z.string(),
  name: z.string(),
  released: z.boolean(),
  /** YYYY-MM-DD. */
  releaseDate: z.string().nullable(),
});
export type JiraVersionInfo = z.infer<typeof jiraVersionSchema>;

export const releasesViewSchema = z.object({
  projects: z.array(
    z.object({
      projectId: idSchema,
      projectName: z.string(),
      repositories: z.array(repositoryReleasesSchema),
      versions: z.array(jiraVersionSchema),
    })
  ),
  /** Repositories the lead Excluded from Releases. */
  excluded: z.array(excludedRepositorySchema),
  issues: issueDirectorySchema,
  freshness: z.array(freshnessSchema),
});
export type ReleasesView = z.infer<typeof releasesViewSchema>;

export const timelineEventKindSchema = z.enum([
  "release",
  "deployment",
  "merge_down",
  "sprint_start",
  "sprint_end",
  "version_due",
  "issue_due",
  // What changed lately: an issue's status, a Merge Request merged.
  "issue_moved",
  "merged",
]);
export type TimelineEventKind = z.infer<typeof timelineEventKindSchema>;

export const timelineEventSchema = z.object({
  key: z.string(),
  kind: timelineEventKindSchema,
  /** An instant, or a whole day as YYYY-MM-DD. */
  at: z.string(),
  /** The event as a sentence and an afterthought, for where it is read as text. */
  title: z.string(),
  detail: z.string().nullable(),
  // The same event in parts, for a screen to draw.
  /** What it is about: an issue key, a Repository, a sprint, a Jira version. */
  subject: z.string(),
  /** The subject in words: an issue's summary, a Merge Request's title. */
  summary: z.string().nullable(),
  /** The status or the branch left behind, when the event is a move. */
  from: z.string().nullable(),
  /** The status or the branch arrived at. On an issue that is due, its status now. */
  to: z.string().nullable(),
  /** The category of `to`, when it is a Jira status. */
  statusCategory: statusCategorySchema.nullable(),
  /** Who did it, or whose it is. */
  person: z.string().nullable(),
  /** What else is worth a few words: a board, a number of commits. */
  note: z.string().nullable(),
  projectName: z.string().nullable(),
  /** The Repository it happened in, when it happened in one. */
  repositoryId: idSchema.nullable(),
  url: z.string().nullable(),
  /** A due date that has passed with the work not done. */
  overdue: z.boolean(),
});
export type TimelineEvent = z.infer<typeof timelineEventSchema>;

export const timelineViewSchema = z.object({
  /** Oldest first; both what happened and what is dated ahead. */
  events: z.array(timelineEventSchema),
  freshness: z.array(freshnessSchema),
});
export type TimelineView = z.infer<typeof timelineViewSchema>;
