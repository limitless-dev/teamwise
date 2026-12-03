import { z } from "zod";

import { idSchema, timestampSchema } from "./common";
import { statusCategorySchema } from "./issues";
import { jiraSourceKindSchema } from "./projects";
import { freshnessSchema } from "./refresh";

export const sprintIssueSchema = z.object({
  key: z.string(),
  url: z.string(),
  summary: z.string(),
  type: z.string().nullable(),
  status: z.string(),
  statusCategory: statusCategorySchema,
  priority: z.string().nullable(),
  assignee: z
    .object({ username: z.string().nullable(), displayName: z.string() })
    .nullable(),
  /** The Member whose Jira username matches the assignee, when there is one. */
  memberId: idSchema.nullable(),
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

const tallySchema = z.object({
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
  issues: z.array(sprintIssueSchema),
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
});

export const sourceBoardSchema = z.object({
  boardId: z.number().int(),
  boardName: z.string(),
  /** "scrum" boards have sprints; others show their open issues instead. */
  boardType: z.string(),
  activeSprints: z.array(sprintSchema),
  upcomingSprints: z.array(upcomingSprintSchema),
  /** Open issues of a board without sprints. Empty for a scrum board. */
  openIssues: z.array(sprintIssueSchema),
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
  /** Issues in active sprints, or open on sprintless boards, with no assignee. */
  unassigned: z.number().int(),
});
export type ProjectSprints = z.infer<typeof projectSprintsSchema>;

export const sprintsViewSchema = z.object({
  projects: z.array(projectSprintsSchema),
  stalledAfterDays: z.number().int(),
  freshness: z.array(freshnessSchema),
});
export type SprintsView = z.infer<typeof sprintsViewSchema>;
