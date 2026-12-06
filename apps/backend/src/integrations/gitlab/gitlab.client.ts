import type { SystemConfig } from "../../config/config";
import { IntegrationHttp, pathBelow } from "../http/integration-http";
import {
  gitlabApprovalsSchema,
  gitlabBranchListSchema,
  gitlabBranchSchema,
  gitlabCompareSchema,
  gitlabDiffListSchema,
  gitlabDiscussionListSchema,
  gitlabEventListSchema,
  gitlabFileSchema,
  gitlabGraphqlVulnerabilitiesSchema,
  gitlabMergeRequestListSchema,
  gitlabMergeRequestSchema,
  gitlabMetadataSchema,
  gitlabNoteSchema,
  gitlabPipelineListSchema,
  gitlabPipelineSchema,
  gitlabProjectListSchema,
  gitlabProjectSchema,
  gitlabTagListSchema,
  gitlabTestReportSchema,
  gitlabTestReportSummarySchema,
  gitlabTodoListSchema,
  gitlabTokenSchema,
  gitlabUserListSchema,
  gitlabUserSchema,
  gitlabVulnerabilityListSchema,
} from "./gitlab.schemas";

export type GitlabClientOptions = SystemConfig & {
  timeoutMs: number;
  fetch?: typeof fetch;
};

/** A numeric project ID, or a full path such as "group/repository". */
export type GitlabProjectRef = number | string;

const projectPath = (project: GitlabProjectRef) =>
  `/api/v4/projects/${encodeURIComponent(String(project))}`;

const STATES = "[DETECTED, CONFIRMED, RESOLVED, DISMISSED]";

/**
 * Two versions of the same query. "full" also asks for the affected
 * dependency and a link; "basic" keeps to fields that have existed for many
 * GitLab versions, for an instance whose schema rejects the full one.
 */
const vulnerabilitiesQuery = (detail: "full" | "basic") => `
query TeamwiseVulnerabilities($fullPath: ID!, $first: Int!, $after: String) {
  project(fullPath: $fullPath) {
    vulnerabilities(first: $first, after: $after, state: ${STATES}, reportType: [DEPENDENCY_SCANNING]) {
      pageInfo { hasNextPage endCursor }
      nodes {
        id
        title
        state
        severity
        reportType
        detectedAt
        resolvedAt
        ${detail === "full" ? "webUrl" : ""}
        location {
          ... on VulnerabilityLocationDependencyScanning {
            file
            ${detail === "full" ? "dependency { version package { name } }" : ""}
          }
        }
      }
    }
  }
}`;

export type VulnerabilityQueryDetail = "full" | "basic";

/**
 * Read access to a self-managed GitLab through REST v4 and GraphQL, signed in
 * with a personal access token (read_api and read_user scopes).
 */
export class GitlabClient {
  readonly http: IntegrationHttp;
  private readonly baseUrl: string | null;

  constructor(options: GitlabClientOptions) {
    this.baseUrl = options.baseUrl;
    this.http = new IntegrationHttp({
      system: "gitlab",
      baseUrl: options.baseUrl,
      authHeaders: options.token ? { "PRIVATE-TOKEN": options.token } : null,
      timeoutMs: options.timeoutMs,
      fetch: options.fetch,
    });
  }

  metadata() {
    return this.http.request({
      path: "/api/v4/metadata",
      schema: gitlabMetadataSchema,
    });
  }

  /** The user the token belongs to. */
  currentUser() {
    return this.http.request({
      path: "/api/v4/user",
      schema: gitlabUserSchema,
    });
  }

  /**
   * Active people, bots left out, whose name or username matches `search`.
   * An instance too old to know `humans` ignores it and lists bots too.
   */
  searchUsers(options: { search: string; perPage?: number }) {
    return this.http.request({
      path: "/api/v4/users",
      query: {
        search: options.search,
        active: true,
        humans: true,
        per_page: options.perPage ?? 20,
      },
      schema: gitlabUserListSchema,
    });
  }

  /** The person with exactly this username: a list of one, or of none. */
  findUser(username: string) {
    return this.http.request({
      path: "/api/v4/users",
      query: { username },
      schema: gitlabUserListSchema,
    });
  }

  /**
   * Where an avatar address from a GitLab answer sits below the base URL, or
   * null when GitLab points somewhere else (Gravatar), which teamwise does
   * not read.
   */
  avatarPath(url: string): string | null {
    return pathBelow(this.baseUrl, url);
  }

  /** The picture at a path from `avatarPath`, read with the token. */
  readAvatar(path: string) {
    return this.http.image({ path, maxBytes: 2_000_000 });
  }

  /** The token owner's pending to-do items: mentions, review requests and so on. */
  listTodos(options: { perPage?: number } = {}) {
    return this.http.request({
      path: "/api/v4/todos",
      query: { per_page: options.perPage ?? 50 },
      schema: gitlabTodoListSchema,
    });
  }

  listMergeRequests(
    options: {
      state?: "opened" | "merged" | "closed" | "all";
      scope?: "all" | "created_by_me" | "assigned_to_me";
      reviewerUsername?: string;
      perPage?: number;
    } = {}
  ) {
    return this.http.request({
      path: "/api/v4/merge_requests",
      query: {
        state: options.state ?? "opened",
        scope: options.scope ?? "all",
        reviewer_username: options.reviewerUsername,
        per_page: options.perPage ?? 50,
      },
      schema: gitlabMergeRequestListSchema,
    });
  }

  /** The token owner's recent activity. Needs the read_user scope. */
  listEvents(options: { perPage?: number } = {}) {
    return this.http.request({
      path: "/api/v4/events",
      query: { per_page: options.perPage ?? 20 },
      schema: gitlabEventListSchema,
    });
  }

  getProject(project: GitlabProjectRef) {
    return this.http.request({
      path: projectPath(project),
      schema: gitlabProjectSchema,
    });
  }

  /** Repositories the token owner is a member of, filtered by name or path. */
  searchProjects(options: { search?: string; perPage?: number } = {}) {
    return this.http.request({
      path: "/api/v4/projects",
      query: {
        membership: true,
        simple: true,
        search: options.search || undefined,
        search_namespaces: options.search ? true : undefined,
        order_by: "last_activity_at",
        per_page: options.perPage ?? 30,
      },
      schema: gitlabProjectListSchema,
    });
  }

  listBranches(
    project: GitlabProjectRef,
    options: { search?: string; perPage?: number } = {}
  ) {
    return this.http.request({
      path: `${projectPath(project)}/repository/branches`,
      query: {
        search: options.search || undefined,
        per_page: options.perPage ?? 100,
      },
      schema: gitlabBranchListSchema,
    });
  }

  getBranch(project: GitlabProjectRef, branch: string) {
    return this.http.request({
      path: `${projectPath(project)}/repository/branches/${encodeURIComponent(branch)}`,
      schema: gitlabBranchSchema,
    });
  }

  /**
   * The commits in `to` that are not in `from`: what would move if `to` were
   * merged into `from`.
   */
  compare(project: GitlabProjectRef, from: string, to: string) {
    return this.http.request({
      path: `${projectPath(project)}/repository/compare`,
      query: { from, to },
      schema: gitlabCompareSchema,
    });
  }

  listPipelines(
    project: GitlabProjectRef,
    options: { ref?: string; perPage?: number } = {}
  ) {
    return this.http.request({
      path: `${projectPath(project)}/pipelines`,
      query: { ref: options.ref, per_page: options.perPage ?? 20 },
      schema: gitlabPipelineListSchema,
    });
  }

  /** One pipeline in full, including its coverage figure. */
  getPipeline(project: GitlabProjectRef, pipelineId: number) {
    return this.http.request({
      path: `${projectPath(project)}/pipelines/${pipelineId}`,
      schema: gitlabPipelineSchema,
    });
  }

  /**
   * What a pipeline's tests came to, per suite. Empty when no job of the
   * pipeline publishes a JUnit report.
   */
  getPipelineTestReportSummary(project: GitlabProjectRef, pipelineId: number) {
    return this.http.request({
      path: `${projectPath(project)}/pipelines/${pipelineId}/test_report_summary`,
      schema: gitlabTestReportSummarySchema,
    });
  }

  /** Every test of a pipeline with its result and the time it took. */
  getPipelineTestReport(project: GitlabProjectRef, pipelineId: number) {
    return this.http.request({
      path: `${projectPath(project)}/pipelines/${pipelineId}/test_report`,
      schema: gitlabTestReportSchema,
      // A large suite makes a large report; give GitLab time to build it.
      timeoutMs: 60_000,
    });
  }

  listTags(project: GitlabProjectRef, options: { perPage?: number } = {}) {
    return this.http.request({
      path: `${projectPath(project)}/repository/tags`,
      query: {
        order_by: "updated",
        sort: "desc",
        per_page: options.perPage ?? 20,
      },
      schema: gitlabTagListSchema,
    });
  }

  /** Ultimate only. GitLab is replacing this REST endpoint with GraphQL. */
  listVulnerabilitiesRest(
    project: GitlabProjectRef,
    options: { perPage?: number } = {}
  ) {
    return this.http.request({
      path: `${projectPath(project)}/vulnerabilities`,
      query: { per_page: options.perPage ?? 20 },
      schema: gitlabVulnerabilityListSchema,
    });
  }

  /**
   * Ultimate only. `fullPath` is the repository's full path, not its ID.
   * Dependency-scanning findings in every state, one page at a time.
   */
  listVulnerabilitiesGraphql(
    fullPath: string,
    options: {
      first?: number;
      after?: string | null;
      detail?: VulnerabilityQueryDetail;
    } = {}
  ) {
    return this.http.request({
      method: "POST",
      path: "/api/graphql",
      body: {
        query: vulnerabilitiesQuery(options.detail ?? "full"),
        variables: {
          fullPath,
          first: options.first ?? 100,
          after: options.after ?? null,
        },
      },
      schema: gitlabGraphqlVulnerabilitiesSchema,
    });
  }

  /** Merge Requests of one Repository, most recently updated first. */
  listProjectMergeRequests(
    project: GitlabProjectRef,
    options: {
      state?: "opened" | "merged" | "closed" | "all";
      /** ISO-8601 instant: only Merge Requests updated after it. */
      updatedAfter?: string;
      /** Only Merge Requests from this branch, into this branch. */
      sourceBranch?: string;
      targetBranch?: string;
      perPage?: number;
    } = {}
  ) {
    return this.http.request({
      path: `${projectPath(project)}/merge_requests`,
      query: {
        state: options.state ?? "opened",
        updated_after: options.updatedAfter,
        source_branch: options.sourceBranch,
        target_branch: options.targetBranch,
        order_by: "updated_at",
        sort: "desc",
        per_page: options.perPage ?? 100,
      },
      schema: gitlabMergeRequestListSchema,
    });
  }

  getMergeRequest(project: GitlabProjectRef, iid: number) {
    return this.http.request({
      path: `${projectPath(project)}/merge_requests/${iid}`,
      schema: gitlabMergeRequestSchema,
    });
  }

  /** The files a Merge Request changes, with their diffs. */
  listMergeRequestDiffs(
    project: GitlabProjectRef,
    iid: number,
    options: { perPage?: number; page?: number } = {}
  ) {
    return this.http.request({
      path: `${projectPath(project)}/merge_requests/${iid}/diffs`,
      query: { per_page: options.perPage ?? 30, page: options.page },
      schema: gitlabDiffListSchema,
    });
  }

  /**
   * One file as it is at a commit, branch or tag. GitLab sends the text
   * base64-encoded; `content` here is already decoded.
   */
  async getFile(project: GitlabProjectRef, path: string, ref: string) {
    const response = await this.http.request({
      path: `${projectPath(project)}/repository/files/${encodeURIComponent(path)}`,
      query: { ref },
      schema: gitlabFileSchema,
    });
    const { content, encoding } = response.data;
    return {
      ...response,
      data: {
        ...response.data,
        content:
          encoding === "base64"
            ? Buffer.from(content, "base64").toString("utf8")
            : content,
      },
    };
  }

  getMergeRequestApprovals(project: GitlabProjectRef, iid: number) {
    return this.http.request({
      path: `${projectPath(project)}/merge_requests/${iid}/approvals`,
      schema: gitlabApprovalsSchema,
    });
  }

  /** What was said on a Merge Request, thread by thread, the oldest first. */
  listMergeRequestDiscussions(
    project: GitlabProjectRef,
    iid: number,
    options: { perPage?: number } = {}
  ) {
    return this.http.request({
      path: `${projectPath(project)}/merge_requests/${iid}/discussions`,
      query: { per_page: options.perPage ?? 100 },
      schema: gitlabDiscussionListSchema,
    });
  }

  /** The token in use, including its scopes. */
  tokenSelf() {
    return this.http.request({
      path: "/api/v4/personal_access_tokens/self",
      schema: gitlabTokenSchema,
    });
  }

  // ── Writes: only ever called from an action the user confirmed. They need
  // the token's `api` scope; `read_api` is refused with 403. ─────────────────

  approveMergeRequest(project: GitlabProjectRef, iid: number) {
    return this.http.request({
      method: "POST",
      path: `${projectPath(project)}/merge_requests/${iid}/approve`,
      schema: gitlabApprovalsSchema,
    });
  }

  addMergeRequestNote(project: GitlabProjectRef, iid: number, body: string) {
    return this.http.request({
      method: "POST",
      path: `${projectPath(project)}/merge_requests/${iid}/notes`,
      body: { body },
      schema: gitlabNoteSchema,
    });
  }
}
