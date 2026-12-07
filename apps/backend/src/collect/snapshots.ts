import { z } from "zod";

import {
  attentionItemSchema,
  commitRefSchema,
  coverageSchema,
  gapSchema,
  issueDirectorySchema,
  issuePersonSchema,
  jiraSourceWorkSchema,
  jiraVersionSchema,
  mergeRequestSchema,
  pipelineStateSchema,
  repositoryReleasesSchema,
  repositoryTestsSchema,
  repositoryVulnerabilitiesSchema,
  timestampSchema,
} from "@teamwise/contracts";

// What each collector stores. Views are assembled from these plus the
// current settings, so a threshold change shows without a new collection.

/**
 * What the priority of a personal item is decided from when the view is
 * built. Each is absent where the kind has no such thing.
 */
export const attentionFactsSchema = z.object({
  /** A Merge Request still marked as a draft. */
  draft: z.boolean().optional(),
  /** Jira's own priority name, e.g. "Highest". */
  jiraPriority: z.string().optional(),
  /** A plain day, YYYY-MM-DD. */
  dueDate: z.string().optional(),
  /** GitLab's action name of a to-do, e.g. "approval_required". */
  todoAction: z.string().optional(),
});
export type AttentionFacts = z.infer<typeof attentionFactsSchema>;

/**
 * A personal item as collected: not yet ranked, nor matched to a subject or
 * to the Repository it is about.
 */
export const collectedAttentionItemSchema = attentionItemSchema
  .omit({ priority: true, subject: true, repositoryId: true })
  .extend({ facts: attentionFactsSchema.optional() });
export type CollectedAttentionItem = z.infer<
  typeof collectedAttentionItemSchema
>;

export const attentionSnapshotSchema = z.object({
  /** Personal items only; team items are derived when the view is built. */
  items: z.array(collectedAttentionItemSchema),
});
export type AttentionSnapshot = z.infer<typeof attentionSnapshotSchema>;

export const pipelinesSnapshotSchema = z.object({
  /** Keyed by Environment ID. Null: the branch has no pipeline. */
  byEnvironment: z.record(z.string(), pipelineStateSchema.nullable()),
});
export type PipelinesSnapshot = z.infer<typeof pipelinesSnapshotSchema>;

export const mergeRequestsSnapshotSchema = z.object({
  open: z.array(mergeRequestSchema),
  merged: z.array(mergeRequestSchema),
  issues: issueDirectorySchema,
});
export type MergeRequestsSnapshot = z.infer<typeof mergeRequestsSnapshotSchema>;

/**
 * An issue of a sprint that has closed, or one resolved a while ago: only
 * what its outcome and its holder are read from.
 */
export const pastIssueSchema = z.object({
  key: z.string(),
  summary: z.string(),
  type: z.string().nullable(),
  /** The issue this one is a Sub-task of. */
  parentKey: z.string().nullable(),
  /** Who held it when teamwise read it, as Jira names them. */
  assignee: issuePersonSchema.nullable(),
  points: z.number().nullable(),
  /** Done, as Jira had it when teamwise read it. */
  done: z.boolean(),
  /** Null: not resolved, or a workflow that sets no resolution. */
  resolvedAt: timestampSchema.nullable(),
});
export type PastIssue = z.infer<typeof pastIssueSchema>;

export const closedSprintSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  startDate: timestampSchema.nullable(),
  /** When it was closed, or was to end when Jira does not say. */
  closedAt: timestampSchema.nullable(),
  issues: z.array(pastIssueSchema),
  /**
   * What it was read with (see `pastReadAs`) and when. A closed sprint is
   * kept between collections, and read again when teamwise would read it
   * differently or the reading is a week old.
   */
  readAs: z.string().default(""),
  readAt: timestampSchema.nullable().default(null),
});
export type ClosedSprint = z.infer<typeof closedSprintSchema>;

/** The past of one board, or of a Jira project that has no board (ADR 0004). */
export const boardHistorySchema = z.object({
  jiraSourceId: z.string(),
  /** Null: a Jira project without a board. */
  boardId: z.number().int().nullable(),
  boardName: z.string(),
  /** Newest first. Empty for a board without sprints. */
  closedSprints: z.array(closedSprintSchema),
  /** Without sprints: the issues resolved in the weeks read. */
  resolved: z.array(pastIssueSchema),
  hasSprints: z.boolean(),
});
export type BoardHistory = z.infer<typeof boardHistorySchema>;

export const sprintsSnapshotSchema = z.object({
  /** The name of Jira's QA field, when it has one teamwise found. */
  qaField: z.string().nullable().default(null),
  projects: z.array(
    z.object({
      projectId: z.string(),
      sources: z.array(jiraSourceWorkSchema),
      /** Absent in a snapshot stored before teamwise read the past. */
      history: z.array(boardHistorySchema).default([]),
    })
  ),
});
export type SprintsSnapshot = z.infer<typeof sprintsSnapshotSchema>;

export const gapsSnapshotSchema = z.object({
  /** Keyed by Repository ID. */
  repositories: z.record(
    z.string(),
    z.object({
      /** Keyed by Environment ID. */
      heads: z.record(
        z.string(),
        z.object({
          branchExists: z.boolean(),
          head: commitRefSchema.nullable(),
        })
      ),
      gaps: z.array(gapSchema),
    })
  ),
  issues: issueDirectorySchema,
});
export type GapsSnapshot = z.infer<typeof gapsSnapshotSchema>;

export const releasesSnapshotSchema = z.object({
  /** Keyed by Repository ID. */
  repositories: z.record(z.string(), repositoryReleasesSchema),
  /** Jira fix versions, keyed by Project ID. */
  versions: z.record(z.string(), z.array(jiraVersionSchema)),
  issues: issueDirectorySchema,
});
export type ReleasesSnapshot = z.infer<typeof releasesSnapshotSchema>;

export const testsSnapshotSchema = z.object({
  /** Keyed by Repository ID. */
  repositories: z.record(
    z.string(),
    z.object({ coverage: coverageSchema, tests: repositoryTestsSchema })
  ),
});
export type TestsSnapshot = z.infer<typeof testsSnapshotSchema>;

export const vulnerabilitiesSnapshotSchema = z.object({
  repositories: z.record(z.string(), repositoryVulnerabilitiesSchema),
});
export type VulnerabilitiesSnapshot = z.infer<
  typeof vulnerabilitiesSnapshotSchema
>;

/** One file as its history and its present state describe it. */
export const codeFileSchema = z.object({
  path: z.string(),
  lines: z.number().int(),
  /** Changes in the time read. */
  changes: z.number().int(),
  churn: z.number().int(),
  /** Bugs whose Fix touched the file, with how many changes named each. */
  fixes: z.array(z.object({ key: z.string(), changes: z.number().int() })),
  /** E-mail addresses of who changed it in the time read, busiest first. */
  authors: z.array(z.string()),
  lastChangedAt: z.string().nullable(),
  markers: z.number().int(),
  samples: z.array(z.object({ line: z.number().int(), text: z.string() })),
});
export type CodeFile = z.infer<typeof codeFileSchema>;

/** A Merge Request as far as Knowledge goes: who looked at which folders. */
export const reviewedChangeSchema = z.object({
  iid: z.number().int(),
  reference: z.string(),
  title: z.string(),
  url: z.string(),
  /** GitLab usernames. */
  author: z.string().nullable(),
  reviewers: z.array(z.string()),
  /** When it was merged. Null: still open. */
  mergedAt: z.string().nullable(),
  /** Its author has not marked it ready for review. */
  draft: z.boolean().default(false),
  /** Folder to how many lines it changes there. */
  folders: z.array(z.tuple([z.string(), z.number().int()])),
});
export type ReviewedChange = z.infer<typeof reviewedChangeSchema>;

/** What Knowledge of a Repository is worked out from. */
export const codeKnowledgeSchema = z.object({
  /** Files whose lines were attributed so far, of those there are. */
  read: z.number().int(),
  total: z.number().int(),
  /** E-mail addresses; the folders name them by position. */
  authors: z.array(z.string()),
  folders: z.array(
    z.object({
      path: z.string(),
      /** Author to the lines of theirs that still stand. */
      lines: z.array(z.tuple([z.number().int(), z.number().int()])),
      /** Author to when they last changed anything here. */
      touched: z.array(z.tuple([z.number().int(), z.string()])),
    })
  ),
  /** Merged in the time read, Deployments and merges down left out. */
  merged: z.array(reviewedChangeSchema),
  open: z.array(reviewedChangeSchema),
});
export type CodeKnowledge = z.infer<typeof codeKnowledgeSchema>;

export const codeRepositorySchema = z.object({
  branch: z.string(),
  commits: z.number().int(),
  lastCommitAt: z.string().nullable(),
  /**
   * Every folder that holds files, with what it holds itself. Areas are
   * laid over these when a screen is built, so renaming one needs no fetch.
   */
  folders: z.array(
    z.object({
      path: z.string(),
      files: z.number().int(),
      lines: z.number().int(),
    })
  ),
  /** Files that changed in the time read or hold a note; the rest are only counted. */
  files: z.array(codeFileSchema),
  authors: z.array(
    z.object({
      email: z.string(),
      name: z.string(),
      commits: z.number().int(),
      firstAt: z.string(),
      lastAt: z.string(),
    })
  ),
  /** Null: read before teamwise worked Knowledge out. */
  knowledge: codeKnowledgeSchema.nullable().default(null),
  /** The latest changes, newest first, for telling what an Area has been through. */
  recent: z
    .array(
      z.object({
        at: z.string(),
        subject: z.string(),
        folders: z.array(z.string()),
      })
    )
    .default([]),
});
export type CodeRepository = z.infer<typeof codeRepositorySchema>;

export const codeSnapshotSchema = z.object({
  /** How far back the changes were read. */
  windowDays: z.number().int(),
  /** Keyed by Repository ID. A Repository that could not be cloned is absent. */
  repositories: z.record(z.string(), codeRepositorySchema),
  issues: issueDirectorySchema,
});
export type CodeSnapshot = z.infer<typeof codeSnapshotSchema>;
