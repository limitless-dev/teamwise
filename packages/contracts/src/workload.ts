import { z } from "zod";

import { idSchema, timestampSchema } from "./common";
import { freshnessSchema } from "./refresh";
import { sprintIssueSchema, tallySchema } from "./sprints";

/** An issue someone holds, tests or has planned, with where it sits. */
export const workloadIssueSchema = sprintIssueSchema.extend({
  projectId: idSchema,
  projectName: z.string(),
  /** The sprint it is in. Null: on a board without sprints. */
  sprint: z.object({ id: z.number().int(), name: z.string() }).nullable(),
  /** How many of the closed sprints read it has been through: Carried over. */
  carriedOver: z.number().int(),
});
export type WorkloadIssue = z.infer<typeof workloadIssueSchema>;

/** One closed sprint in a person's past: how many issues they held in it. */
export const heldSprintSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  closedAt: timestampSchema.nullable(),
  /** Issues held, Sub-tasks and finished ones included. */
  held: z.number().int(),
  /** Whether the Usual is averaged over this sprint. */
  counted: z.boolean(),
});
export type HeldSprint = z.infer<typeof heldSprintSchema>;

/** A person's past on one board: a row of closed sprints. */
export const personPastSchema = z.object({
  projectId: idSchema,
  projectName: z.string(),
  boardId: z.number().int(),
  boardName: z.string(),
  /** Oldest first. */
  sprints: z.array(heldSprintSchema),
  /** Null: too few closed sprints with them in to say. */
  usual: z.number().nullable(),
  /** What they hold in the board's active sprints. Null: none is active. */
  heldNow: z.number().int().nullable(),
});
export type PersonPast = z.infer<typeof personPastSchema>;

/** What one person is carrying across every Project. */
export const workloadPersonSchema = z.object({
  /** The Member's ID, or a name of teamwise's own for someone who is not one. */
  id: z.string(),
  memberId: idSchema.nullable(),
  displayName: z.string(),
  jiraUsername: z.string().nullable(),
  gitlabUsername: z.string().nullable(),
  /** The Projects they hold work in or have a Team in. */
  projectIds: z.array(idSchema),
  teamIds: z.array(idSchema),
  issueTally: tallySchema,
  pointTally: tallySchema.nullable(),
  /** What they hold now, finished ones included. */
  issues: z.array(workloadIssueSchema),
  /** Open issues they are the QA of. Beside the load, not in it. */
  toTest: z.array(workloadIssueSchema),
  /** What the next sprint already gives them. Planned, so not in the load. */
  plannedNext: z.array(workloadIssueSchema),
  stalledIssues: z.number().int(),
  blockedIssues: z.number().int(),
  /** Open Merge Requests they wrote. */
  openMergeRequests: z.number().int(),
  /** Open Merge Requests waiting for their review. */
  reviewsWaiting: z.number().int(),
  /**
   * What they hold in the active sprints of the boards they have a Usual on,
   * finished ones included, so it can be set beside `usual`. Null: no Usual.
   */
  held: z.number().int().nullable(),
  /** Their Usual on those same boards, added up. */
  usual: z.number().nullable(),
  aboveUsual: z.boolean(),
  past: z.array(personPastSchema),
});
export type WorkloadPerson = z.infer<typeof workloadPersonSchema>;

/** What became of a closed sprint's issues, or of a week's. */
export const outcomeSchema = z.object({
  finished: z.number().int(),
  /** Null for a week: nothing is carried over from a week. */
  carriedOver: z.number().int().nullable(),
  /** Null when no issue of the board carries story points. */
  finishedPoints: z.number().nullable(),
  carriedOverPoints: z.number().nullable(),
});
export type Outcome = z.infer<typeof outcomeSchema>;

/** One sprint or week the outcomes are counted for. */
export const outcomePeriodSchema = z.object({
  id: z.string(),
  /** A sprint's name. Empty for a week, which its dates name. */
  name: z.string(),
  startDate: timestampSchema.nullable(),
  endDate: timestampSchema.nullable(),
});
export type OutcomePeriod = z.infer<typeof outcomePeriodSchema>;

/**
 * What a Project and each of its Teams finished on one board, period by
 * period. Said of a Team or a Project only, never of a person.
 */
export const boardOutcomesSchema = z.object({
  projectId: idSchema,
  projectName: z.string(),
  /** Null: a Jira project without a board. */
  boardId: z.number().int().nullable(),
  boardName: z.string(),
  /** Closed sprints, or calendar weeks for a board without sprints. */
  by: z.enum(["sprints", "weeks"]),
  /** Oldest first. */
  periods: z.array(outcomePeriodSchema),
  /** The Project as a whole first, then each Team. */
  rows: z.array(
    z.object({
      /** Null for the Project as a whole and for people in no Team. */
      teamId: idSchema.nullable(),
      name: z.string(),
      whole: z.boolean(),
      /** One for each period. */
      outcomes: z.array(outcomeSchema),
    })
  ),
});
export type BoardOutcomes = z.infer<typeof boardOutcomesSchema>;

export const workloadViewSchema = z.object({
  people: z.array(workloadPersonSchema),
  /** Open issues nobody holds: no assignee, or a Placeholder for one. */
  unassigned: z.array(workloadIssueSchema),
  outcomes: z.array(boardOutcomesSchema),
  /** For the filters: every Project with people to show, and its Teams. */
  projects: z.array(
    z.object({
      projectId: idSchema,
      projectName: z.string(),
      teams: z.array(z.object({ teamId: idSchema, teamName: z.string() })),
    })
  ),
  usualSprints: z.number().int(),
  aboveUsualPercent: z.number().int(),
  stalledAfterDays: z.number().int(),
  /** The name of Jira's QA field, or null when teamwise found none. */
  qaField: z.string().nullable(),
  freshness: z.array(freshnessSchema),
});
export type WorkloadView = z.infer<typeof workloadViewSchema>;
