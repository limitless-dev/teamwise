import { Injectable } from "@nestjs/common";

import type { MergeRequest } from "@teamwise/contracts";

import {
  GitlabClient,
  type GitlabProjectRef,
} from "../integrations/gitlab/gitlab.client";
import type { GitlabMergeRequest } from "../integrations/gitlab/gitlab.schemas";
import { PARALLEL, type Collected, type Collector } from "./collector";
import { environmentMerge } from "./environment-merge";
import {
  mapLimit,
  mergeRequestReference,
  ProblemLog,
  toIso,
  type IssueKeyFinder,
} from "./helpers";
import { IssueLookupService } from "./issue-lookup.service";
import { KnownIssueKeys } from "./known-issue-keys";
import type { MergeRequestsSnapshot } from "./snapshots";
import {
  gitlabRef,
  repositoriesRead,
  type Workspace,
  type WorkspaceProject,
  type WorkspaceRepository,
} from "./workspace";

/** How far back merged Merge Requests are read: enough for the timeline. */
export const MERGED_WINDOW_DAYS = 60;

/** How many open Merge Requests of one Repository are looked into at once. */
const REVIEWS_AT_ONCE = 2;

function toMergeRequest(
  mr: GitlabMergeRequest,
  project: WorkspaceProject,
  repository: WorkspaceRepository,
  findKeys: IssueKeyFinder
): MergeRequest {
  const person = (user: { username: string; name?: string | null }) => ({
    username: user.username,
    name: user.name ?? user.username,
  });
  const now = new Date().toISOString();
  return {
    id: mr.id,
    iid: mr.iid,
    gitlabProjectId: mr.project_id,
    repositoryId: repository.id,
    repositoryName: repository.label,
    projectId: project.id,
    projectName: project.name,
    reference: mergeRequestReference(mr.web_url, mr.iid),
    title: mr.title,
    url: mr.web_url,
    state: mr.state === "merged" ? "merged" : "opened",
    author: mr.author ? person(mr.author) : null,
    reviewers: (mr.reviewers ?? []).map(person),
    sourceBranch: mr.source_branch,
    targetBranch: mr.target_branch,
    draft: mr.draft ?? /^(draft|wip)\b/i.test(mr.title),
    hasConflicts: mr.has_conflicts ?? false,
    headSha: mr.sha ?? null,
    pipeline: null,
    approvals: null,
    comments: mr.user_notes_count ?? 0,
    createdAt: toIso(mr.created_at) ?? now,
    updatedAt: toIso(mr.updated_at) ?? now,
    mergedAt: toIso(mr.merged_at),
    issueKeys: findKeys(mr.title, mr.source_branch, mr.description),
    environmentMerge: environmentMerge(
      repository,
      mr.source_branch,
      mr.target_branch
    ),
    stale: false,
  };
}

/** Open and recently merged Merge Requests of every Repository. */
@Injectable()
export class MergeRequestsCollector implements Collector<MergeRequestsSnapshot> {
  constructor(
    private readonly gitlab: GitlabClient,
    private readonly issues: IssueLookupService,
    private readonly knownKeys: KnownIssueKeys
  ) {}

  async collect(
    workspace: Workspace
  ): Promise<Collected<MergeRequestsSnapshot>> {
    const log = new ProblemLog();
    const findKeys = await this.knownKeys.finder(workspace);
    const updatedAfter = new Date(
      Date.now() - MERGED_WINDOW_DAYS * 86_400_000
    ).toISOString();
    const open: MergeRequest[] = [];
    const merged: MergeRequest[] = [];

    await mapLimit(
      repositoriesRead(workspace, "mergeRequests"),
      PARALLEL,
      async ({ project, repository }) => {
        const ref = gitlabRef(repository);
        const [opened, done] = await Promise.all([
          log.attempt(
            "gitlab",
            `Open Merge Requests of ${repository.gitlabPath}`,
            () => this.gitlab.listProjectMergeRequests(ref, { state: "opened" })
          ),
          log.attempt(
            "gitlab",
            `Merged Merge Requests of ${repository.gitlabPath}`,
            () =>
              this.gitlab.listProjectMergeRequests(ref, {
                state: "merged",
                updatedAfter,
              })
          ),
        ]);
        const convert = (mr: GitlabMergeRequest) =>
          toMergeRequest(mr, project, repository, findKeys);
        if (opened.ok) {
          open.push(
            ...(await mapLimit(
              opened.value.data.map(convert),
              REVIEWS_AT_ONCE,
              (mr) => this.withReview(log, ref, mr)
            ))
          );
        }
        if (done.ok) merged.push(...done.value.data.map(convert));
      }
    );

    open.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    merged.sort((a, b) =>
      (b.mergedAt ?? b.updatedAt).localeCompare(a.mergedAt ?? a.updatedAt)
    );

    const issues = await this.issues.lookup(
      [...open, ...merged.slice(0, 40)].flatMap((mr) => mr.issueKeys)
    );
    return {
      data: { open, merged, issues },
      problems: log.problems,
      outage: log.outage,
    };
  }

  /**
   * Adds what the list of Merge Requests does not carry: what the latest
   * pipeline of the source branch said, and who approved. Two reads for each
   * open Merge Request; when one fails, the Merge Request is listed without
   * that part.
   */
  private async withReview(
    log: ProblemLog,
    ref: GitlabProjectRef,
    mr: MergeRequest
  ): Promise<MergeRequest> {
    const [single, approvals] = await Promise.all([
      log.attempt("gitlab", `Pipeline of ${mr.reference}`, () =>
        this.gitlab.getMergeRequest(ref, mr.iid)
      ),
      log.attempt("gitlab", `Approvals of ${mr.reference}`, () =>
        this.gitlab.getMergeRequestApprovals(ref, mr.iid)
      ),
    ]);
    const pipeline = single.ok ? single.value.data.head_pipeline : null;
    return {
      ...mr,
      pipeline: pipeline
        ? { status: pipeline.status, url: pipeline.web_url ?? null }
        : null,
      approvals: approvals.ok
        ? {
            approvedBy: (approvals.value.data.approved_by ?? []).flatMap(
              ({ user }) =>
                user
                  ? [
                      {
                        username: user.username,
                        name: user.name ?? user.username,
                      },
                    ]
                  : []
            ),
            left: approvals.value.data.approvals_left ?? null,
          }
        : null,
    };
  }
}
