import { z } from "zod";

// Shapes of the self-managed GitLab REST (v4) and GraphQL responses teamwise
// reads. Only the fields teamwise uses are listed, and anything GitLab may
// leave out is optional.

export const gitlabMetadataSchema = z.object({
  version: z.string(),
  revision: z.string().nullish(),
  /** True on Enterprise Edition. Does not reveal the licence tier. */
  enterprise: z.boolean().nullish(),
  /** "free" | "premium" | "ultimate". Only sent by recent versions. */
  plan: z.string().nullish(),
});
export type GitlabMetadata = z.infer<typeof gitlabMetadataSchema>;

export const gitlabUserSchema = z.object({
  id: z.number(),
  username: z.string(),
  name: z.string(),
  /** Absent for someone with no avatar; may point at Gravatar. */
  avatar_url: z.string().nullish(),
  web_url: z.string().nullish(),
  /** "active", "blocked" and so on. */
  state: z.string().nullish(),
});
export type GitlabUser = z.infer<typeof gitlabUserSchema>;
export const gitlabUserListSchema = z.array(gitlabUserSchema);

const gitlabUserRefSchema = z.object({
  id: z.number().nullish(),
  username: z.string(),
  name: z.string().nullish(),
});

export const gitlabProjectSchema = z.object({
  id: z.number(),
  name: z.string(),
  path_with_namespace: z.string(),
  web_url: z.string(),
  default_branch: z.string().nullish(),
});
export type GitlabProject = z.infer<typeof gitlabProjectSchema>;
export const gitlabProjectListSchema = z.array(gitlabProjectSchema);

const gitlabCommitSchema = z.object({
  id: z.string(),
  short_id: z.string().nullish(),
  title: z.string().nullish(),
  message: z.string().nullish(),
  author_name: z.string().nullish(),
  created_at: z.string().nullish(),
  committed_date: z.string().nullish(),
  /** More than one parent marks a merge commit. */
  parent_ids: z.array(z.string()).nullish(),
  web_url: z.string().nullish(),
});
export type GitlabCommit = z.infer<typeof gitlabCommitSchema>;

export const gitlabBranchSchema = z.object({
  name: z.string(),
  default: z.boolean().nullish(),
  commit: gitlabCommitSchema.nullish(),
});
export type GitlabBranch = z.infer<typeof gitlabBranchSchema>;
export const gitlabBranchListSchema = z.array(gitlabBranchSchema);

export const gitlabCompareSchema = z.object({
  /** Commits reachable from `to` but not from `from`. */
  commits: z.array(gitlabCommitSchema),
  /** True when GitLab gave up computing the diff; commits are still listed. */
  compare_timeout: z.boolean().nullish(),
  compare_same_ref: z.boolean().nullish(),
});
export type GitlabCompare = z.infer<typeof gitlabCompareSchema>;

export const gitlabPipelineSchema = z.object({
  id: z.number(),
  status: z.string(),
  ref: z.string().nullish(),
  sha: z.string().nullish(),
  web_url: z.string().nullish(),
  created_at: z.string().nullish(),
  updated_at: z.string().nullish(),
  /** A percentage as text, e.g. "87.5". Only on the single-pipeline response. */
  coverage: z.string().nullish(),
  /** Seconds the pipeline ran for. Only on the single-pipeline response. */
  duration: z.number().nullish(),
});
export type GitlabPipeline = z.infer<typeof gitlabPipelineSchema>;
export const gitlabPipelineListSchema = z.array(gitlabPipelineSchema);

export const gitlabTagSchema = z.object({
  name: z.string(),
  target: z.string().nullish(),
  message: z.string().nullish(),
  commit: gitlabCommitSchema.nullish(),
  release: z
    .object({
      tag_name: z.string().nullish(),
      description: z.string().nullish(),
    })
    .nullish(),
});
export type GitlabTag = z.infer<typeof gitlabTagSchema>;
export const gitlabTagListSchema = z.array(gitlabTagSchema);

export const gitlabMergeRequestSchema = z.object({
  id: z.number(),
  iid: z.number(),
  project_id: z.number(),
  title: z.string(),
  state: z.string(),
  web_url: z.string(),
  source_branch: z.string(),
  target_branch: z.string(),
  author: gitlabUserRefSchema.nullish(),
  reviewers: z.array(gitlabUserRefSchema).nullish(),
  assignees: z.array(gitlabUserRefSchema).nullish(),
  description: z.string().nullish(),
  draft: z.boolean().nullish(),
  has_conflicts: z.boolean().nullish(),
  user_notes_count: z.number().nullish(),
  labels: z.array(z.string()).nullish(),
  /** The commit the source branch is at, or was at when it was merged. */
  sha: z.string().nullish(),
  /**
   * The one commit a merge with "squash commits" put on the target in place
   * of the source's own. Null when the merge kept the source's commits.
   */
  squash_commit_sha: z.string().nullish(),
  created_at: z.string(),
  updated_at: z.string(),
  merged_at: z.string().nullish(),
  /** Only on the single-Merge-Request response. */
  head_pipeline: z
    .object({ status: z.string(), web_url: z.string().nullish() })
    .nullish(),
});
export type GitlabMergeRequest = z.infer<typeof gitlabMergeRequestSchema>;
export const gitlabMergeRequestListSchema = z.array(gitlabMergeRequestSchema);

export const gitlabTodoSchema = z.object({
  id: z.number(),
  /** e.g. "mentioned", "review_requested", "assigned", "build_failed". */
  action_name: z.string(),
  target_type: z.string(),
  target_url: z.string().nullish(),
  body: z.string().nullish(),
  state: z.string(),
  created_at: z.string(),
  author: gitlabUserRefSchema.nullish(),
  project: z
    .object({ id: z.number(), path_with_namespace: z.string().nullish() })
    .nullish(),
  /** The Merge Request, issue or commit the to-do is about. */
  target: z
    .looseObject({
      iid: z.number().nullish(),
      title: z.string().nullish(),
    })
    .nullish(),
});
export type GitlabTodo = z.infer<typeof gitlabTodoSchema>;
export const gitlabTodoListSchema = z.array(gitlabTodoSchema);

export const gitlabEventSchema = z.object({
  id: z.number(),
  action_name: z.string(),
  target_type: z.string().nullish(),
  target_title: z.string().nullish(),
  created_at: z.string(),
  project_id: z.number().nullish(),
});
export const gitlabEventListSchema = z.array(gitlabEventSchema);

/** REST vulnerability (Ultimate). GitLab marks this API as being replaced by GraphQL. */
export const gitlabVulnerabilitySchema = z.object({
  id: z.number(),
  title: z.string(),
  state: z.string(),
  severity: z.string(),
  report_type: z.string().nullish(),
  created_at: z.string().nullish(),
  resolved_at: z.string().nullish(),
});
export const gitlabVulnerabilityListSchema = z.array(gitlabVulnerabilitySchema);

/** The GraphQL envelope: data may be null and errors may sit beside it. */
export const gitlabGraphqlVulnerabilitiesSchema = z.object({
  data: z
    .object({
      project: z
        .object({
          vulnerabilities: z.object({
            pageInfo: z
              .object({
                hasNextPage: z.boolean().nullish(),
                endCursor: z.string().nullish(),
              })
              .nullish(),
            nodes: z.array(
              z.object({
                id: z.string(),
                title: z.string().nullish(),
                state: z.string().nullish(),
                severity: z.string().nullish(),
                reportType: z.string().nullish(),
                detectedAt: z.string().nullish(),
                resolvedAt: z.string().nullish(),
                webUrl: z.string().nullish(),
                location: z
                  .object({
                    file: z.string().nullish(),
                    dependency: z
                      .object({
                        version: z.string().nullish(),
                        package: z
                          .object({ name: z.string().nullish() })
                          .nullish(),
                      })
                      .nullish(),
                  })
                  .nullish(),
              })
            ),
          }),
        })
        .nullable(),
    })
    .nullish(),
  errors: z.array(z.object({ message: z.string() })).nullish(),
});
export type GitlabGraphqlVulnerabilities = z.infer<
  typeof gitlabGraphqlVulnerabilitiesSchema
>;

export const gitlabDiffSchema = z.object({
  old_path: z.string().nullish(),
  new_path: z.string().nullish(),
  diff: z.string().nullish(),
  new_file: z.boolean().nullish(),
  deleted_file: z.boolean().nullish(),
  renamed_file: z.boolean().nullish(),
});
export type GitlabDiff = z.infer<typeof gitlabDiffSchema>;
export const gitlabDiffListSchema = z.array(gitlabDiffSchema);

/** A file at one ref. `content` is in `encoding`, which GitLab sets to base64. */
export const gitlabFileSchema = z.object({
  file_path: z.string().nullish(),
  size: z.number().nullish(),
  encoding: z.string().nullish(),
  content: z.string(),
});
export type GitlabFile = z.infer<typeof gitlabFileSchema>;

export const gitlabApprovalsSchema = z.object({
  approved: z.boolean().nullish(),
  approvals_left: z.number().nullish(),
  approved_by: z
    .array(z.object({ user: gitlabUserRefSchema.nullish() }))
    .nullish(),
});
export type GitlabApprovals = z.infer<typeof gitlabApprovalsSchema>;

export const gitlabNoteSchema = z.object({ id: z.number() });

/**
 * One thread on a Merge Request: a comment with its replies, or a single
 * comment nobody can reply to (`individual_note`). GitLab's own remarks
 * ("added 2 commits") come as notes with `system` set.
 */
export const gitlabDiscussionSchema = z.object({
  id: z.string(),
  individual_note: z.boolean().nullish(),
  notes: z.array(
    z.object({
      id: z.number(),
      body: z.string().nullish(),
      author: gitlabUserRefSchema.nullish(),
      created_at: z.string(),
      system: z.boolean().nullish(),
      resolvable: z.boolean().nullish(),
      resolved: z.boolean().nullish(),
      /** Only on a comment left on a line of the changes. */
      position: z
        .object({
          new_path: z.string().nullish(),
          old_path: z.string().nullish(),
          new_line: z.number().nullish(),
          old_line: z.number().nullish(),
        })
        .nullish(),
    })
  ),
});
export type GitlabDiscussion = z.infer<typeof gitlabDiscussionSchema>;
export const gitlabDiscussionListSchema = z.array(gitlabDiscussionSchema);

/** The token teamwise is signed in with: what it may do and when it ends. */
export const gitlabTokenSchema = z.object({
  name: z.string().nullish(),
  scopes: z.array(z.string()),
  expires_at: z.string().nullish(),
  active: z.boolean().nullish(),
});
export type GitlabToken = z.infer<typeof gitlabTokenSchema>;

// ── Test reports (what a pipeline's JUnit artifacts said) ────────────────────

const testCounts = {
  total_count: z.number().nullish(),
  success_count: z.number().nullish(),
  failed_count: z.number().nullish(),
  skipped_count: z.number().nullish(),
  error_count: z.number().nullish(),
  /** Seconds, summed over the tests. */
  total_time: z.number().nullish(),
};

/** Totals per suite, without the tests themselves: cheap to read. */
export const gitlabTestReportSummarySchema = z.object({
  total: z
    .object({
      time: z.number().nullish(),
      count: z.number().nullish(),
      success: z.number().nullish(),
      failed: z.number().nullish(),
      skipped: z.number().nullish(),
      error: z.number().nullish(),
    })
    .nullish(),
  test_suites: z.array(z.object({ name: z.string(), ...testCounts })).nullish(),
});
export type GitlabTestReportSummary = z.infer<
  typeof gitlabTestReportSummarySchema
>;

export const gitlabTestCaseSchema = z.object({
  /** "success", "failed", "skipped" or "error". */
  status: z.string(),
  name: z.string(),
  classname: z.string().nullish(),
  file: z.string().nullish(),
  /** Seconds this test took. */
  execution_time: z.number().nullish(),
});
export type GitlabTestCase = z.infer<typeof gitlabTestCaseSchema>;

/** The whole report: every suite with every test. Can be large. */
export const gitlabTestReportSchema = z.object({
  ...testCounts,
  test_suites: z
    .array(
      z.object({
        name: z.string(),
        ...testCounts,
        test_cases: z.array(gitlabTestCaseSchema).nullish(),
      })
    )
    .nullish(),
});
export type GitlabTestReport = z.infer<typeof gitlabTestReportSchema>;
