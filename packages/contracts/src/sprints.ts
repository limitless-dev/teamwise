import { z } from "zod";

import { idSchema, timestampSchema } from "./common";
import { statusCategorySchema } from "./issues";
import { jiraSourceKindSchema } from "./projects";
import { freshnessSchema } from "./refresh";

/** Someone Jira names on an issue, who may or may not be a Member. */
export const issuePersonSchema = z.object({
  username: z.string().nullable(),
  displayName: z.string(),
});

/** Another issue that Jira links to this one. */
export const issueLinkSchema = z.object({
  /** How this issue stands to the other, in Jira's words: "is blocked by". */
  relation: z.string(),
  key: z.string(),
  url: z.string(),
  summary: z.string(),
  type: z.string().nullable(),
  status: z.string().nullable(),
  statusCategory: statusCategorySchema.nullable(),
});
export type IssueLink = z.infer<typeof issueLinkSchema>;

export const sprintIssueSchema = z.object({
  key: z.string(),
  url: z.string(),
  summary: z.string(),
  type: z.string().nullable(),
  status: z.string(),
  statusCategory: statusCategorySchema,
  priority: z.string().nullable(),
  /** Who holds it. Null when nobody does, or only a Placeholder. */
  assignee: issuePersonSchema.nullable(),
  /** The Member whose Jira username matches the assignee, when there is one. */
  memberId: idSchema.nullable(),
  /** The Placeholder Jira names as the assignee; `assignee` is then null. */
  placeholder: issuePersonSchema.nullable().default(null),
  /** Who tests it, from Jira's QA field. Null when nobody is named there. */
  qa: issuePersonSchema.nullable().default(null),
  /** The Member whose Jira username matches the QA, when there is one. */
  qaMemberId: idSchema.nullable().default(null),
  /** The issue this one is a Sub-task of. */
  parentKey: z.string().nullable().default(null),
  /** The issues Jira links to this one. Its Sub-tasks are not among them. */
  links: z.array(issueLinkSchema).default([]),
  /** Story points. Null when the issue has none or Jira has no such field. */
  points: z.number().nullable(),
  updatedAt: timestampSchema.nullable(),
  /** When the status last changed. */
  statusChangedAt: timestampSchema.nullable(),
  /** That change itself, when Jira's history records it. */
  lastStatusChange: z
    .object({
      from: z.string().nullable(),
      to: z.string(),
      by: z.string().nullable(),
    })
    .nullable()
    .default(null),
  /** YYYY-MM-DD. */
  dueDate: z.string().nullable(),
  fixVersions: z.array(z.string()),
  /** Flagged as an impediment, or in a status named "blocked". */
  blocked: z.boolean(),
  /** Not done, and its status has not changed for longer than the threshold. */
  stalled: z.boolean(),
});
export type SprintIssue = z.infer<typeof sprintIssueSchema>;

export const tallySchema = z.object({
  todo: z.number(),
  inProgress: z.number(),
  done: z.number(),
});
export type Tally = z.infer<typeof tallySchema>;

export const sprintSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  state: z.string(),
  startDate: timestampSchema.nullable(),
  endDate: timestampSchema.nullable(),
  goal: z.string().nullable(),
  /** Every issue in the sprint, Sub-tasks among them. */
  issues: z.array(sprintIssueSchema),
  /** Counts the issues that are not Sub-tasks, as Jira's own board does. */
  issueTally: tallySchema,
  /** Null when no issue carries story points. */
  pointTally: tallySchema.nullable(),
});
export type Sprint = z.infer<typeof sprintSchema>;

export const upcomingSprintSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  startDate: timestampSchema.nullable(),
  endDate: timestampSchema.nullable(),
  /** What is planned into it so far. */
  issues: z.array(sprintIssueSchema).default([]),
});
export type UpcomingSprint = z.infer<typeof upcomingSprintSchema>;

export const sourceBoardSchema = z.object({
  boardId: z.number().int(),
  boardName: z.string(),
  /** "scrum" boards have sprints; others show their open issues instead. */
  boardType: z.string(),
  activeSprints: z.array(sprintSchema),
  upcomingSprints: z.array(upcomingSprintSchema),
  /** Open issues of a board without sprints. Empty for a scrum board. */
  openIssues: z.array(sprintIssueSchema),
  /** The Backlog of a scrum board: open issues that are in no sprint. */
  backlog: z.array(sprintIssueSchema).default([]),
  /** How many issues Jira says the Backlog holds; more than were read, if long. */
  backlogTotal: z.number().int().default(0),
});
export type SourceBoard = z.infer<typeof sourceBoardSchema>;

export const jiraSourceWorkSchema = z.object({
  jiraSourceId: idSchema,
  kind: jiraSourceKindSchema,
  externalId: z.string(),
  name: z.string(),
  boards: z.array(sourceBoardSchema),
  /** Open issues of a Jira project that has no board. */
  openIssues: z.array(sprintIssueSchema),
  problem: z.string().nullable(),
});
export type JiraSourceWork = z.infer<typeof jiraSourceWorkSchema>;

/** What one person is carrying right now. */
export const workloadSchema = z.object({
  /** Null for someone who does work but is not recorded as a Member. */
  memberId: idSchema.nullable(),
  displayName: z.string(),
  issueTally: tallySchema,
  pointTally: tallySchema.nullable(),
  /** Keys of the issues not yet done. */
  openIssueKeys: z.array(z.string()),
  /** Keys of the issues not yet done that they are the QA of. */
  qaIssueKeys: z.array(z.string()).default([]),
  stalledIssues: z.number().int(),
  blockedIssues: z.number().int(),
  /** Open Merge Requests they wrote. */
  openMergeRequests: z.number().int(),
  /** Open Merge Requests waiting for their review. */
  reviewsWaiting: z.number().int(),
});
export type Workload = z.infer<typeof workloadSchema>;

export const teamWorkloadSchema = z.object({
  /** Null for the group of people who belong to no Team of this Project. */
  teamId: idSchema.nullable(),
  teamName: z.string(),
  members: z.array(workloadSchema),
});
export type TeamWorkload = z.infer<typeof teamWorkloadSchema>;

export const projectSprintsSchema = z.object({
  projectId: idSchema,
  projectName: z.string(),
  sources: z.array(jiraSourceWorkSchema),
  teams: z.array(teamWorkloadSchema),
  /**
   * Issues in active sprints, or open on sprintless boards, that nobody
   * holds: without an assignee, or with a Placeholder for one.
   */
  unassigned: z.number().int(),
});
export type ProjectSprints = z.infer<typeof projectSprintsSchema>;

export const sprintsViewSchema = z.object({
  projects: z.array(projectSprintsSchema),
  stalledAfterDays: z.number().int(),
  /** The name of Jira's QA field, or null when teamwise found none. */
  qaField: z.string().nullable().default(null),
  freshness: z.array(freshnessSchema),
});
export type SprintsView = z.infer<typeof sprintsViewSchema>;
