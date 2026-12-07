import type { SystemConfig } from "../../config/config";
import { IntegrationHttp, pathBelow } from "../http/integration-http";
import {
  JIRA_ISSUE_FIELDS,
  JIRA_WORK_FIELDS,
  jiraBoardPageSchema,
  jiraBoardSchema,
  jiraCommentPageSchema,
  jiraCreatedCommentSchema,
  jiraCreatedIssueSchema,
  jiraFieldListSchema,
  jiraNoContentSchema,
  jiraPermissionsSchema,
  jiraProjectListSchema,
  jiraProjectSchema,
  jiraSearchSchema,
  jiraServerInfoSchema,
  jiraSprintPageSchema,
  jiraTransitionsSchema,
  jiraUserListSchema,
  jiraUserSchema,
  jiraVersionListSchema,
  type JiraIssue,
  type JiraSprint,
} from "./jira.schemas";

/** A board with more closed sprints than this many pages is read no further. */
const MAX_SPRINT_PAGES = 20;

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
  private readonly baseUrl: string | null;

  constructor(options: JiraClientOptions) {
    this.baseUrl = options.baseUrl;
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

  /**
   * Active people whose username, name or e-mail address matches `query`.
   * Jira decides how it matches; teamwise only passes the text on.
   */
  searchUsers(options: { query: string; maxResults?: number }) {
    return this.http.request({
      path: "/rest/api/2/user/search",
      query: { username: options.query, maxResults: options.maxResults ?? 20 },
      schema: jiraUserListSchema,
    });
  }

  /** One person by username. Jira answers 404 when there is no such user. */
  getUser(username: string) {
    return this.http.request({
      path: "/rest/api/2/user",
      query: { username },
      schema: jiraUserSchema,
    });
  }

  /**
   * Where an avatar address from a Jira answer sits below the base URL, or
   * null when Jira points somewhere else (Gravatar, another host name), which
   * teamwise does not read.
   */
  avatarPath(url: string): string | null {
    return pathBelow(this.baseUrl, url);
  }

  /** The picture at a path from `avatarPath`, read with the token. */
  readAvatar(path: string) {
    return this.http.image({ path, maxBytes: 2_000_000 });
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

  /** Whether the token's user may create issues in a project. */
  async mayCreateIssues(projectKey: string) {
    const response = await this.http.request({
      path: "/rest/api/2/mypermissions",
      query: { projectKey, permissions: "CREATE_ISSUES" },
      schema: jiraPermissionsSchema,
    });
    return {
      ...response,
      data: response.data.permissions.CREATE_ISSUES?.havePermission ?? false,
    };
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
    options: { state?: string; maxResults?: number; startAt?: number } = {}
  ) {
    return this.http.request({
      path: `/rest/agile/1.0/board/${encodeURIComponent(String(boardId))}/sprint`,
      query: {
        state: options.state,
        maxResults: options.maxResults ?? 50,
        startAt: options.startAt,
      },
      schema: jiraSprintPageSchema,
    });
  }

  /**
   * The closed sprints of a board, the last to close first, up to `limit`.
   * Jira lists a board's sprints oldest first and has no way to ask for the
   * end of the list, so the list is read through, a page at a time.
   */
  async listClosedSprints(
    boardId: number | string,
    limit: number
  ): Promise<JiraSprint[]> {
    const pageSize = 50;
    const closed: JiraSprint[] = [];
    for (let page = 0; page < MAX_SPRINT_PAGES; page += 1) {
      const response = await this.listSprints(boardId, {
        state: "closed",
        startAt: page * pageSize,
        maxResults: pageSize,
      });
      const { values, isLast } = response.data;
      closed.push(...values);
      if (isLast === true || values.length < pageSize) break;
    }
    const closedAt = (sprint: JiraSprint) =>
      Date.parse(sprint.completeDate ?? sprint.endDate ?? "") || 0;
    return closed
      .map((sprint, index) => ({ sprint, index }))
      .sort(
        (a, b) => closedAt(b.sprint) - closedAt(a.sprint) || b.index - a.index
      )
      .slice(0, limit)
      .map(({ sprint }) => sprint);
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
    options: {
      jql?: string;
      maxResults?: number;
      fields?: readonly string[];
    } = {}
  ) {
    return this.http.request({
      path: `/rest/agile/1.0/board/${encodeURIComponent(String(boardId))}/issue`,
      query: {
        jql: options.jql,
        maxResults: options.maxResults ?? 100,
        fields: (options.fields ?? JIRA_ISSUE_FIELDS).join(","),
      },
      schema: jiraSearchSchema,
    });
  }

  /**
   * One page of a scrum board's Backlog: its open issues that are in no
   * active or future sprint, in the order the board ranks them.
   */
  listBacklog(
    boardId: number | string,
    options: {
      maxResults?: number;
      startAt?: number;
      fields?: readonly string[];
    } = {}
  ) {
    return this.http.request({
      path: `/rest/agile/1.0/board/${encodeURIComponent(String(boardId))}/backlog`,
      query: {
        maxResults: options.maxResults ?? 50,
        startAt: options.startAt,
        fields: (options.fields ?? JIRA_WORK_FIELDS).join(","),
      },
      schema: jiraSearchSchema,
    });
  }

  /** A board's Backlog page by page, up to `limit`; `total` is Jira's count. */
  async readBacklog(
    boardId: number | string,
    options: { fields?: readonly string[]; limit?: number } = {}
  ): Promise<{ issues: JiraIssue[]; total: number }> {
    const limit = options.limit ?? 200;
    const issues: JiraIssue[] = [];
    let total = 0;
    while (issues.length < limit) {
      const page = await this.listBacklog(boardId, {
        fields: options.fields,
        startAt: issues.length,
        maxResults: Math.min(100, limit - issues.length),
      });
      total = page.data.total;
      issues.push(...page.data.issues);
      if (page.data.issues.length === 0 || issues.length >= total) break;
    }
    return { issues, total };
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

  /** A new issue. Jira checks the fields against the project's create screen. */
  createIssue(issue: {
    projectKey: string;
    issueType: string;
    summary: string;
    description: string;
  }) {
    return this.http.request({
      method: "POST",
      path: "/rest/api/2/issue",
      body: {
        fields: {
          project: { key: issue.projectKey },
          issuetype: { name: issue.issueType },
          summary: issue.summary,
          description: issue.description,
        },
      },
      schema: jiraCreatedIssueSchema,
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

  /** Sets fields of one issue, e.g. its QA. Jira checks each against the issue's edit screen. */
  setIssueFields(issueKey: string, fields: Record<string, unknown>) {
    return this.http.request({
      method: "PUT",
      path: `/rest/api/2/issue/${encodeURIComponent(issueKey)}`,
      body: { fields },
      schema: jiraNoContentSchema,
    });
  }

  /** Moves up to 50 issues into an active or future sprint. */
  moveToSprint(sprintId: number, issueKeys: string[]) {
    return this.http.request({
      method: "POST",
      path: `/rest/agile/1.0/sprint/${sprintId}/issue`,
      body: { issues: issueKeys },
      schema: jiraNoContentSchema,
    });
  }

  /** Takes up to 50 issues out of their sprint, back to the Backlog. */
  moveToBacklog(issueKeys: string[]) {
    return this.http.request({
      method: "POST",
      path: "/rest/agile/1.0/backlog/issue",
      body: { issues: issueKeys },
      schema: jiraNoContentSchema,
    });
  }
}
