import type { SystemConfig } from "../../config/config";
import { IntegrationHttp } from "../http/integration-http";
import {
  JIRA_ISSUE_FIELDS,
  jiraBoardPageSchema,
  jiraBoardSchema,
  jiraCommentPageSchema,
  jiraCreatedCommentSchema,
  jiraFieldListSchema,
  jiraNoContentSchema,
  jiraProjectListSchema,
  jiraProjectSchema,
  jiraSearchSchema,
  jiraServerInfoSchema,
  jiraSprintPageSchema,
  jiraTransitionsSchema,
  jiraUserSchema,
  jiraVersionListSchema,
  type JiraIssue,
} from "./jira.schemas";

export type JiraClientOptions = SystemConfig & {
  timeoutMs: number;
  fetch?: typeof fetch;
};

/**
 * Read access to Jira Server / Data Center through its REST API
 * (/rest/api/2) and the Jira Software agile API (/rest/agile/1.0), signed in
 * with a personal access token.
 */
export class JiraClient {
  readonly http: IntegrationHttp;

  constructor(options: JiraClientOptions) {
    this.http = new IntegrationHttp({
      system: "jira",
      baseUrl: options.baseUrl,
      authHeaders: options.token
        ? { Authorization: `Bearer ${options.token}` }
        : null,
      timeoutMs: options.timeoutMs,
      fetch: options.fetch,
    });
  }

  serverInfo() {
    return this.http.request({
      path: "/rest/api/2/serverInfo",
      schema: jiraServerInfoSchema,
    });
  }

  /** The user the token belongs to. */
  myself() {
    return this.http.request({
      path: "/rest/api/2/myself",
      schema: jiraUserSchema,
    });
  }

  searchIssues(options: {
    jql: string;
    maxResults?: number;
    startAt?: number;
    fields?: readonly string[];
    /** Adds each issue's change history. Only available on GET. */
    withChangelog?: boolean;
  }) {
    return this.http.request({
      path: "/rest/api/2/search",
      query: {
        jql: options.jql,
        maxResults: options.maxResults ?? 50,
        startAt: options.startAt,
        fields: (options.fields ?? JIRA_ISSUE_FIELDS).join(","),
        expand: options.withChangelog ? "changelog" : undefined,
      },
      schema: jiraSearchSchema,
    });
  }

  listProjects() {
    return this.http.request({
      path: "/rest/api/2/project",
      schema: jiraProjectListSchema,
    });
  }

  getProject(key: string) {
    return this.http.request({
      path: `/rest/api/2/project/${encodeURIComponent(key)}`,
      schema: jiraProjectSchema,
    });
  }

  listVersions(projectKey: string) {
    return this.http.request({
      path: `/rest/api/2/project/${encodeURIComponent(projectKey)}/versions`,
      schema: jiraVersionListSchema,
    });
  }

  /** Newest first, so a long thread still shows its latest comments. */
  listComments(issueKey: string, options: { maxResults?: number } = {}) {
    return this.http.request({
      path: `/rest/api/2/issue/${encodeURIComponent(issueKey)}/comment`,
      query: { maxResults: options.maxResults ?? 50, orderBy: "-created" },
      schema: jiraCommentPageSchema,
    });
  }

  listBoards(options: { projectKeyOrId?: string; maxResults?: number } = {}) {
    return this.http.request({
      path: "/rest/agile/1.0/board",
      query: {
        projectKeyOrId: options.projectKeyOrId,
        maxResults: options.maxResults ?? 50,
      },
      schema: jiraBoardPageSchema,
    });
  }

  getBoard(boardId: number | string) {
    return this.http.request({
      path: `/rest/agile/1.0/board/${encodeURIComponent(String(boardId))}`,
      schema: jiraBoardSchema,
    });
  }

  listSprints(
    boardId: number | string,
    options: { state?: string; maxResults?: number } = {}
  ) {
    return this.http.request({
      path: `/rest/agile/1.0/board/${encodeURIComponent(String(boardId))}/sprint`,
      query: { state: options.state, maxResults: options.maxResults ?? 50 },
      schema: jiraSprintPageSchema,
    });
  }

  /**
   * Every issue a JQL query matches, page by page, up to `limit`. `total`
   * is Jira's own count, which may be larger than what was read.
   */
  async searchAllIssues(options: {
    jql: string;
    fields?: readonly string[];
    withChangelog?: boolean;
    limit?: number;
  }): Promise<{ issues: JiraIssue[]; total: number }> {
    const limit = options.limit ?? 300;
    const issues: JiraIssue[] = [];
    let total = 0;
    while (issues.length < limit) {
      const page = await this.searchIssues({
        jql: options.jql,
        fields: options.fields,
        withChangelog: options.withChangelog,
        startAt: issues.length,
        maxResults: Math.min(100, limit - issues.length),
      });
      total = page.data.total;
      issues.push(...page.data.issues);
      if (page.data.issues.length === 0 || issues.length >= total) break;
    }
    return { issues, total };
  }

  /**
   * Issues of one board, which works for boards without sprints too. The
   * board's own filter decides what belongs to it.
   */
  listBoardIssues(
    boardId: number | string,
    options: { jql?: string; maxResults?: number } = {}
  ) {
    return this.http.request({
      path: `/rest/agile/1.0/board/${encodeURIComponent(String(boardId))}/issue`,
      query: {
        jql: options.jql,
        maxResults: options.maxResults ?? 100,
        fields: JIRA_ISSUE_FIELDS.join(","),
      },
      schema: jiraSearchSchema,
    });
  }

  /** Every field Jira knows, used to find custom ones such as story points. */
  listFields() {
    return this.http.request({
      path: "/rest/api/2/field",
      schema: jiraFieldListSchema,
    });
  }

  /** The status changes the token owner may make to this issue right now. */
  listTransitions(issueKey: string) {
    return this.http.request({
      path: `/rest/api/2/issue/${encodeURIComponent(issueKey)}/transitions`,
      schema: jiraTransitionsSchema,
    });
  }

  // ── Writes: only ever called from an action the user confirmed ────────────

  addComment(issueKey: string, body: string) {
    return this.http.request({
      method: "POST",
      path: `/rest/api/2/issue/${encodeURIComponent(issueKey)}/comment`,
      body: { body },
      schema: jiraCreatedCommentSchema,
    });
  }

  transitionIssue(issueKey: string, transitionId: string) {
    return this.http.request({
      method: "POST",
      path: `/rest/api/2/issue/${encodeURIComponent(issueKey)}/transitions`,
      body: { transition: { id: transitionId } },
      schema: jiraNoContentSchema,
    });
  }

  /** A null username leaves the issue unassigned. */
  assignIssue(issueKey: string, username: string | null) {
    return this.http.request({
      method: "PUT",
      path: `/rest/api/2/issue/${encodeURIComponent(issueKey)}/assignee`,
      body: { name: username },
      schema: jiraNoContentSchema,
    });
  }
}
