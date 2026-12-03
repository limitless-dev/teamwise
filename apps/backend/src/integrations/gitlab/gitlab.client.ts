import type { SystemConfig } from "../../config/config";
import { IntegrationHttp } from "../http/integration-http";
import {
  gitlabApprovalsSchema,
  gitlabBranchListSchema,
  gitlabBranchSchema,
  gitlabCompareSchema,
  gitlabDiffListSchema,
  gitlabEventListSchema,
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
  gitlabTodoListSchema,
  gitlabTokenSchema,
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

  constructor(options: GitlabClientOptions) {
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
      perPage?: number;
    } = {}
  ) {
    return this.http.request({
      path: `${projectPath(project)}/merge_requests`,
      query: {
        state: options.state ?? "opened",
        updated_after: options.updatedAfter,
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
    options: { perPage?: number } = {}
  ) {
    return this.http.request({
      path: `${projectPath(project)}/merge_requests/${iid}/diffs`,
      query: { per_page: options.perPage ?? 30 },
      schema: gitlabDiffListSchema,
    });
  }

  getMergeRequestApprovals(project: GitlabProjectRef, iid: number) {
    return this.http.request({
      path: `${projectPath(project)}/merge_requests/${iid}/approvals`,
      schema: gitlabApprovalsSchema,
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
