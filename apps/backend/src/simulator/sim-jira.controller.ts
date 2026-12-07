import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpException,
  HttpStatus,
  Param,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import type { FastifyRequest } from "fastify";

import {
  SIM_DIRECTORY,
  SIM_JIRA,
  SIM_JIRA_ISSUE_TYPES,
  SIM_JIRA_LINK_TYPES,
  SIM_JIRA_STATUSES,
  SIM_ME,
  SIM_ME_JIRA_REF,
  simJiraKey,
  simJiraPerson,
  simRankOf,
  simSprintsOf,
  type SimJiraIssue,
  type SimPerson,
} from "./fixtures/world";
import { simAvatarSvg } from "./sim-avatar";
import { SimTokenGuard } from "./sim-token.guard";

const notFound = (message: string) =>
  new HttpException(
    { errorMessages: [message], errors: {} },
    HttpStatus.NOT_FOUND
  );

const badRequest = (message: string) =>
  new HttpException(
    { errorMessages: [message], errors: {} },
    HttpStatus.BAD_REQUEST
  );

const paged = <T>(values: T[], startAt = 0, maxResults = 50) => {
  const page = values.slice(startAt, startAt + maxResults);
  return {
    startAt,
    maxResults,
    total: values.length,
    isLast: startAt + page.length >= values.length,
    values: page,
  };
};

const toInt = (value: string | undefined, fallback: number) => {
  const parsed = Number.parseInt(value ?? "", 10);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const now = () => new Date().toISOString().replace("Z", "+0000");

const statusOf = (name: string) =>
  SIM_JIRA_STATUSES.find((status) => status.name === name) ??
  SIM_JIRA_STATUSES[0]!;

const findIssue = (key: string) => {
  const issue = SIM_JIRA.issues.find((candidate) => candidate.key === key);
  if (!issue) throw notFound("Issue Does Not Exist");
  return issue;
};

/**
 * Just enough JQL for the queries teamwise sends. Real Jira parses JQL
 * properly; this recognises the handful of clauses in use and ignores the
 * rest. ORDER BY is read by `inOrder`.
 */
function matchesJql(issue: SimJiraIssue, jql: string): boolean {
  const text = jql.toLowerCase();
  if (
    /assignee\s*=\s*currentuser\(\)/.test(text) &&
    issue.assignee?.name !== SIM_ME.jira.name
  ) {
    return false;
  }
  const project = /project\s*=\s*"?([a-z][a-z0-9_]*)"?/.exec(text)?.[1];
  if (project && !issue.key.toLowerCase().startsWith(`${project}-`))
    return false;
  // A sprint's Sub-tasks come back with it, as they do from real Jira, and
  // so does an issue that went on from it into a later sprint.
  const sprint = /sprint\s*=\s*(\d+)/.exec(text)?.[1];
  if (sprint && !simSprintsOf(issue).includes(Number(sprint))) return false;
  const resolvedDays = /resolved\s*>=\s*-(\d+)d/.exec(text)?.[1];
  if (
    resolvedDays &&
    (issue.resolved === null ||
      Date.parse(issue.resolved.replace("+0000", "Z")) <
        Date.now() - Number(resolvedDays) * 86_400_000)
  ) {
    return false;
  }
  if (/issuetype\s+in\s+subtaskissuetypes\(\)/.test(text) && !issue.parent) {
    return false;
  }
  if (
    /statuscategory\s*!=\s*"?done"?/.test(text) &&
    statusOf(issue.status).category === "done"
  ) {
    return false;
  }
  const keys = /key\s+in\s*\(([^)]*)\)/.exec(text)?.[1];
  if (keys) {
    const wanted = keys.split(",").map((key) => key.trim().replace(/"/g, ""));
    if (!wanted.includes(issue.key.toLowerCase())) return false;
  }
  const days = /updated\s*>=\s*-(\d+)d/.exec(text)?.[1];
  if (
    days &&
    Date.parse(issue.updated.replace("+0000", "Z")) <
      Date.now() - Number(days) * 86_400_000
  ) {
    return false;
  }
  const comment = /comment\s*~\s*"([^"]+)"/.exec(text)?.[1];
  if (comment) {
    const comments = SIM_JIRA.comments[issue.key] ?? [];
    if (!comments.some((c) => c.body.toLowerCase().includes(comment)))
      return false;
  }
  return true;
}

/** Real Jira rejects a `key in (…)` list that names an issue it does not have. */
function rejectUnknownKeys(jql: string) {
  const keys = /key\s+in\s*\(([^)]*)\)/i.exec(jql)?.[1];
  if (!keys) return;
  for (const raw of keys.split(",")) {
    const key = raw.trim().replace(/"/g, "").toUpperCase();
    if (key && !SIM_JIRA.issues.some((issue) => issue.key === key)) {
      throw badRequest(
        `An issue with key '${key}' does not exist for field 'key'.`
      );
    }
  }
}

/**
 * The issues in the order a query asks for. Real Jira orders by any field;
 * this knows the board's ranking, which is what the Sprints screen stands
 * in, and leaves the issues as they are written for any other order. Like
 * real Jira it refuses a custom field it does not have.
 */
function inOrder(
  issues: SimJiraIssue[],
  jql: string,
  /** The board endpoints rank what they list unless asked otherwise. */
  rankedByDefault: boolean
): SimJiraIssue[] {
  const order = /\border\s+by\s+([^\s,]+)(?:\s+(asc|desc))?/i.exec(jql);
  const field = order?.[1]?.toLowerCase();
  const custom = /^cf\[(\d+)\]$/.exec(field ?? "")?.[1];
  const named = custom
    ? SIM_JIRA.fields.find((one) => one.id === `customfield_${custom}`)
    : SIM_JIRA.fields.find((one) => one.name.toLowerCase() === field);
  if (custom && !named) {
    throw badRequest(
      `Field 'cf[${custom}]' does not exist or you do not have permission to view it.`
    );
  }
  const ranked = order ? named?.name === "Rank" : rankedByDefault;
  if (!ranked) return issues;
  const sign = order?.[2]?.toLowerCase() === "desc" ? -1 : 1;
  return [...issues].sort((a, b) => sign * (simRankOf(a) - simRankOf(b)));
}

const QA_FIELD = "customfield_10300";

/** An issue as Jira names it inside another one. */
function toIssueRef(key: string) {
  const issue = SIM_JIRA.issues.find((candidate) => candidate.key === key);
  if (!issue) return null;
  const status = statusOf(issue.status);
  return {
    id: issue.key.replace(/\D/g, "").padStart(5, "1"),
    key: issue.key,
    self: `https://jira.example.invalid/rest/api/2/issue/${issue.key}`,
    fields: {
      summary: issue.summary,
      status: {
        id: status.id,
        name: status.name,
        statusCategory: { key: status.category, name: status.category },
      },
      priority: { name: issue.priority },
      issuetype: { name: issue.type, subtask: issue.parent !== null },
    },
  };
}

function toIssueLinks(issue: SimJiraIssue) {
  return issue.links.flatMap((link, index) => {
    const other = toIssueRef(link.key);
    if (!other) return [];
    const type = SIM_JIRA_LINK_TYPES[link.type];
    return [
      {
        id: `${issue.key.replace(/\D/g, "")}${index}`,
        type: { ...type, name: link.type },
        // This issue is at one end; the link names the issue at the other.
        ...(link.direction === "outward"
          ? { outwardIssue: other }
          : { inwardIssue: other }),
      },
    ];
  });
}

function toIssue(issue: SimJiraIssue, withChangelog: boolean) {
  const status = statusOf(issue.status);
  const parent = issue.parent ? toIssueRef(issue.parent) : null;
  return {
    id: issue.key.replace(/\D/g, "").padStart(5, "1"),
    key: issue.key,
    self: `https://jira.example.invalid/rest/api/2/issue/${issue.key}`,
    fields: {
      summary: issue.summary,
      created: issue.created,
      updated: issue.updated,
      resolutiondate: issue.resolved,
      status: {
        id: status.id,
        name: status.name,
        statusCategory: { key: status.category, name: status.category },
      },
      issuetype: { name: issue.type, subtask: issue.parent !== null },
      assignee: issue.assignee,
      ...(parent ? { parent } : {}),
      subtasks: SIM_JIRA.issues
        .filter((candidate) => candidate.parent === issue.key)
        .map((subtask) => toIssueRef(subtask.key)),
      issuelinks: toIssueLinks(issue),
      priority: { name: issue.priority },
      duedate: issue.due,
      labels: [],
      fixVersions: issue.fixVersion
        ? [{ id: `v-${issue.fixVersion}`, name: issue.fixVersion }]
        : [],
      customfield_10106: issue.points,
      customfield_10200: issue.flagged ? [{ value: "Impediment" }] : null,
      [QA_FIELD]: issue.qa,
    },
    ...(withChangelog
      ? {
          changelog: {
            startAt: 0,
            maxResults: 1,
            total: 1,
            histories: [
              {
                id: "70001",
                created: issue.statusChanged,
                author: issue.statusChangedBy,
                items: [
                  {
                    field: "status",
                    fieldtype: "jira",
                    fromString: issue.previousStatus,
                    toString: issue.status,
                  },
                ],
              },
            ],
          },
        }
      : {}),
  };
}

function searchResult(
  jql: string,
  startAt: string | undefined,
  maxResults: string | undefined,
  expand: string | undefined,
  /** Given by a board endpoint: the issues of that board. */
  within?: SimJiraIssue[]
) {
  rejectUnknownKeys(jql);
  const matches = inOrder(
    (within ?? SIM_JIRA.issues).filter((issue) => matchesJql(issue, jql)),
    jql,
    within !== undefined
  );
  const start = toInt(startAt, 0);
  const size = toInt(maxResults, 50);
  return {
    startAt: start,
    maxResults: size,
    total: matches.length,
    issues: matches
      .slice(start, start + size)
      .map((issue) => toIssue(issue, (expand ?? "").includes("changelog"))),
  };
}

/** Jira's built-in avatar for someone who never chose one. */
const DEFAULT_AVATAR_ID = "10122";

/** Where this simulated Jira is being reached, as it would put in a link. */
const jiraBase = (request: FastifyRequest) =>
  `${request.protocol}://${request.headers.host}/sim/jira`;

type SimJiraAccount = SimPerson & { jira: NonNullable<SimPerson["jira"]> };

const jiraAccounts = () =>
  SIM_DIRECTORY.filter(
    (person): person is SimJiraAccount => person.jira !== null
  );

/** A user as /rest/api/2/user and the user search give it. */
function toJiraUser(person: SimJiraAccount, base: string) {
  const { username, email, avatar, active } = person.jira;
  const key = simJiraKey(username);
  const picture =
    avatar === "own"
      ? `ownerId=${encodeURIComponent(key)}&avatarId=10700`
      : `avatarId=${DEFAULT_AVATAR_ID}`;
  const sized = (size: string | null) =>
    `${base}/secure/useravatar?${size ? `size=${size}&` : ""}${picture}`;
  return {
    self: `${base}/rest/api/2/user?username=${encodeURIComponent(username)}`,
    key,
    name: username,
    emailAddress: email,
    avatarUrls: {
      "48x48": sized(null),
      "24x24": sized("small"),
      "16x16": sized("xsmall"),
      "32x32": sized("medium"),
    },
    displayName: person.name,
    active,
    deleted: false,
    timeZone: "UTC",
    locale: "en_US",
  };
}

/** Simulated Jira Server / Data Center: /rest/api/2 and /rest/agile/1.0. */
@Controller("sim/jira/rest")
@UseGuards(new SimTokenGuard("jira"))
export class SimJiraController {
  @Get("api/2/serverInfo")
  serverInfo() {
    return { ...SIM_JIRA.serverInfo, serverTime: new Date().toISOString() };
  }

  @Get("api/2/myself")
  myself(@Req() request: FastifyRequest) {
    const me = jiraAccounts().find(
      (person) => person.jira.username === SIM_ME.jira.name
    )!;
    return toJiraUser(me, jiraBase(request));
  }

  /**
   * Jira matches from the start of the username, of the name or any word in
   * it, or of the e-mail address: "kay" finds Yusuf Kaya, "usuf" does not.
   */
  @Get("api/2/user/search")
  searchUsers(
    @Req() request: FastifyRequest,
    @Query("username") query?: string,
    @Query("startAt") startAt?: string,
    @Query("maxResults") maxResults?: string,
    @Query("includeInactive") includeInactive?: string
  ) {
    const term = query?.trim().toLowerCase();
    if (!term) return [];
    const start = toInt(startAt, 0);
    return jiraAccounts()
      .filter((person) => person.jira.active || includeInactive === "true")
      .filter((person) =>
        [
          person.jira.username,
          person.jira.email,
          person.name,
          ...person.name.split(/\s+/),
        ].some((text) => text.toLowerCase().startsWith(term))
      )
      .slice(start, start + toInt(maxResults, 50))
      .map((person) => toJiraUser(person, jiraBase(request)));
  }

  @Get("api/2/user")
  getUser(@Req() request: FastifyRequest, @Query("username") name?: string) {
    const person = jiraAccounts().find(
      (candidate) =>
        candidate.jira.username.toLowerCase() === name?.toLowerCase()
    );
    if (!person) throw notFound(`The user named '${name}' does not exist`);
    return toJiraUser(person, jiraBase(request));
  }

  @Get("api/2/field")
  fields() {
    return SIM_JIRA.fields;
  }

  @Get("api/2/search")
  search(
    @Query("jql") jql = "",
    @Query("startAt") startAt?: string,
    @Query("maxResults") maxResults?: string,
    @Query("expand") expand?: string
  ) {
    return searchResult(jql, startAt, maxResults, expand);
  }

  @Get("api/2/project")
  projects() {
    return SIM_JIRA.projects;
  }

  @Get("api/2/project/:key")
  project(@Param("key") key: string) {
    const project = SIM_JIRA.projects.find((p) => p.key === key.toUpperCase());
    if (!project)
      throw notFound(`No project could be found with key '${key}'.`);
    return {
      ...project,
      issueTypes: SIM_JIRA_ISSUE_TYPES.map((name) => ({
        name,
        subtask: name === "Sub-task",
      })),
    };
  }

  @Get("api/2/mypermissions")
  myPermissions(@Query("projectKey") projectKey?: string) {
    const known = SIM_JIRA.projects.some(
      (project) => project.key === projectKey?.toUpperCase()
    );
    if (!known) {
      throw notFound(`No project could be found with key '${projectKey}'.`);
    }
    return {
      permissions: {
        CREATE_ISSUES: {
          id: "11",
          key: "CREATE_ISSUES",
          name: "Create Issues",
          havePermission: true,
        },
      },
    };
  }

  @Post("api/2/issue")
  @HttpCode(201)
  createIssue(
    @Body()
    body: {
      fields?: {
        project?: { key?: string };
        issuetype?: { name?: string };
        summary?: string;
        description?: string;
      };
    }
  ) {
    const fields = body?.fields ?? {};
    const project = SIM_JIRA.projects.find(
      (candidate) => candidate.key === fields.project?.key
    );
    // Jira answers a rejected create with the fields at fault.
    const errors: Record<string, string> = {};
    if (!project) errors.project = "project is required";
    if (!fields.summary?.trim()) {
      errors.summary = "You must specify a summary of the issue.";
    }
    const type = SIM_JIRA_ISSUE_TYPES.find(
      (name) => name === fields.issuetype?.name
    );
    if (!type) errors.issuetype = "The issue type selected is invalid.";
    else if (type === "Sub-task") {
      errors.parent =
        "Issue type is a sub-task but parent issue key or id not specified.";
    }
    if (Object.keys(errors).length > 0) {
      throw new HttpException(
        { errorMessages: [], errors },
        HttpStatus.BAD_REQUEST
      );
    }
    const number =
      Math.max(
        0,
        ...SIM_JIRA.issues
          .filter((issue) => issue.key.startsWith(`${project!.key}-`))
          .map((issue) => Number(issue.key.split("-")[1]))
      ) + 1;
    const key = `${project!.key}-${number}`;
    SIM_JIRA.issues.push({
      key,
      type: type!,
      summary: fields.summary!.trim(),
      status: "To Do",
      assignee: null,
      qa: null,
      sprint: null,
      closedSprints: [],
      resolved: null,
      parent: null,
      links: [],
      created: now(),
      updated: now(),
      statusChanged: now(),
      previousStatus: "Backlog",
      statusChangedBy: SIM_ME_JIRA_REF,
      points: null,
      priority: "Medium",
      flagged: false,
      fixVersion: null,
      due: null,
    });
    return { id: String(30_000 + number), key, self: `sim/issue/${key}` };
  }

  @Get("api/2/project/:key/versions")
  versions(@Param("key") key: string) {
    const versions = SIM_JIRA.versions[key.toUpperCase()];
    if (!versions)
      throw notFound(`No project could be found with key '${key}'.`);
    return versions;
  }

  @Get("api/2/issue/:key/comment")
  comments(@Param("key") key: string, @Query("orderBy") orderBy?: string) {
    findIssue(key);
    const comments = [...(SIM_JIRA.comments[key] ?? [])];
    if (orderBy === "-created") comments.reverse();
    return { startAt: 0, maxResults: 50, total: comments.length, comments };
  }

  @Post("api/2/issue/:key/comment")
  @HttpCode(201)
  addComment(@Param("key") key: string, @Body() body: { body?: string }) {
    const issue = findIssue(key);
    if (!body?.body?.trim()) throw badRequest("Comment body can not be empty!");
    const comment = {
      id: String(60_000 + Math.floor(Math.random() * 9999)),
      author: SIM_ME_JIRA_REF,
      created: now(),
      body: body.body,
    };
    (SIM_JIRA.comments[key] ??= []).push(comment);
    issue.updated = now();
    return comment;
  }

  @Get("api/2/issue/:key/transitions")
  transitions(@Param("key") key: string) {
    const issue = findIssue(key);
    return {
      transitions: SIM_JIRA_STATUSES.filter(
        (status) => status.name !== issue.status
      ).map((status) => ({
        id: status.id,
        name: status.name,
        to: { id: status.id, name: status.name },
      })),
    };
  }

  @Post("api/2/issue/:key/transitions")
  @HttpCode(204)
  transition(
    @Param("key") key: string,
    @Body() body: { transition?: { id?: string } }
  ) {
    const issue = findIssue(key);
    const target = SIM_JIRA_STATUSES.find(
      (status) => status.id === body?.transition?.id
    );
    if (!target || target.name === issue.status) {
      throw badRequest("Transition id is not valid for this issue.");
    }
    issue.previousStatus = issue.status;
    issue.statusChangedBy = SIM_ME_JIRA_REF;
    issue.status = target.name;
    issue.statusChanged = now();
    issue.resolved = target.category === "done" ? now() : null;
    issue.updated = now();
  }

  @Put("api/2/issue/:key/assignee")
  @HttpCode(204)
  assign(@Param("key") key: string, @Body() body: { name?: string | null }) {
    const issue = findIssue(key);
    if (!body?.name) {
      issue.assignee = null;
    } else {
      const person = simJiraPerson(body.name);
      if (!person) {
        throw badRequest(`User '${body.name}' does not exist.`);
      }
      issue.assignee = person;
    }
    issue.updated = now();
  }

  /** Edits fields of an issue. Only the QA field is one teamwise writes. */
  @Put("api/2/issue/:key")
  @HttpCode(204)
  editIssue(
    @Param("key") key: string,
    @Body() body: { fields?: Record<string, unknown> }
  ) {
    const issue = findIssue(key);
    for (const [field, value] of Object.entries(body?.fields ?? {})) {
      if (field !== QA_FIELD) {
        throw new HttpException(
          {
            errorMessages: [],
            errors: {
              [field]: `Field '${field}' cannot be set. It is not on the appropriate screen, or unknown.`,
            },
          },
          HttpStatus.BAD_REQUEST
        );
      }
      const name =
        typeof value === "object" && value !== null
          ? (value as { name?: unknown }).name
          : null;
      if (value === null) {
        issue.qa = null;
      } else {
        const person = typeof name === "string" ? simJiraPerson(name) : null;
        if (!person) {
          throw new HttpException(
            {
              errorMessages: [],
              errors: { [field]: `User '${String(name)}' does not exist.` },
            },
            HttpStatus.BAD_REQUEST
          );
        }
        issue.qa = person;
      }
    }
    issue.updated = now();
  }

  @Get("agile/1.0/board")
  boards(
    @Query("projectKeyOrId") projectKey?: string,
    @Query("startAt") startAt?: string,
    @Query("maxResults") maxResults?: string
  ) {
    const boards = SIM_JIRA.boards
      .filter(
        (board) => !projectKey || board.projectKey === projectKey.toUpperCase()
      )
      .map(({ projectKey: _projectKey, ...board }) => board);
    return paged(boards, toInt(startAt, 0), toInt(maxResults, 50));
  }

  @Get("agile/1.0/board/:id")
  board(@Param("id") id: string) {
    const { projectKey: _projectKey, ...rest } = this.findBoard(id);
    return rest;
  }

  @Get("agile/1.0/board/:id/issue")
  boardIssues(
    @Param("id") id: string,
    @Query("jql") jql = "",
    @Query("startAt") startAt?: string,
    @Query("maxResults") maxResults?: string
  ) {
    const board = this.findBoard(id);
    return searchResult(
      jql,
      startAt,
      maxResults,
      undefined,
      SIM_JIRA.issues.filter((issue) =>
        issue.key.startsWith(`${board.projectKey}-`)
      )
    );
  }

  @Get("agile/1.0/board/:id/sprint")
  sprints(
    @Param("id") id: string,
    @Query("state") state?: string,
    @Query("startAt") startAt?: string,
    @Query("maxResults") maxResults?: string
  ) {
    const board = this.findBoard(id);
    if (board.type !== "scrum") {
      // What real Jira answers for a kanban board.
      throw badRequest("The board does not support sprints");
    }
    const sprints = SIM_JIRA.sprints[board.id] ?? [];
    const states = state?.split(",").map((s) => s.trim());
    return paged(
      sprints.filter(
        (sprint) => !states || states.includes(String(sprint.state))
      ),
      toInt(startAt, 0),
      toInt(maxResults, 50)
    );
  }

  /**
   * A scrum board's Backlog: its open issues that are in no active or future
   * sprint. Parents only; their Sub-tasks are named in their `subtasks`.
   */
  @Get("agile/1.0/board/:id/backlog")
  backlog(
    @Param("id") id: string,
    @Query("jql") jql = "",
    @Query("startAt") startAt?: string,
    @Query("maxResults") maxResults?: string
  ) {
    const board = this.findBoard(id);
    if (board.type !== "scrum") {
      throw badRequest("The board does not support sprints");
    }
    const open = new Set(
      (SIM_JIRA.sprints[board.id] ?? [])
        .filter((sprint) => sprint.state !== "closed")
        .map((sprint) => sprint.id)
    );
    return searchResult(
      jql,
      startAt,
      maxResults,
      undefined,
      SIM_JIRA.issues.filter(
        (issue) =>
          issue.key.startsWith(`${board.projectKey}-`) &&
          issue.parent === null &&
          (issue.sprint === null || !open.has(issue.sprint)) &&
          statusOf(issue.status).category !== "done"
      )
    );
  }

  /** Moves issues into a sprint that has not been closed. At most 50. */
  @Post("agile/1.0/sprint/:id/issue")
  @HttpCode(204)
  moveToSprint(@Param("id") id: string, @Body() body: { issues?: unknown }) {
    const sprint = Object.values(SIM_JIRA.sprints)
      .flat()
      .find((candidate) => candidate.id === Number(id));
    if (!sprint) throw notFound("Sprint does not exist.");
    if (sprint.state === "closed") {
      throw badRequest("Issues cannot be moved to a closed sprint.");
    }
    for (const issue of this.movable(body?.issues)) {
      issue.sprint = Number(id);
      issue.updated = now();
    }
  }

  /** Takes issues out of their sprint, back to the Backlog. At most 50. */
  @Post("agile/1.0/backlog/issue")
  @HttpCode(204)
  moveToBacklog(@Body() body: { issues?: unknown }) {
    for (const issue of this.movable(body?.issues)) {
      issue.sprint = null;
      issue.updated = now();
    }
  }

  /** The issues a move names, refused as a whole when one cannot move. */
  private movable(keys: unknown): SimJiraIssue[] {
    if (!Array.isArray(keys) || keys.length === 0) {
      throw badRequest("No issues were given.");
    }
    if (keys.length > 50) {
      throw badRequest("At most 50 issues can be moved in one operation.");
    }
    return keys.map((key) => {
      const issue = findIssue(String(key));
      if (issue.parent !== null) {
        // A Sub-task is wherever its parent is.
        throw badRequest(
          `Issue ${issue.key} is a sub-task and cannot be moved on its own.`
        );
      }
      return issue;
    });
  }

  private findBoard(id: string) {
    const board = SIM_JIRA.boards.find((b) => b.id === Number(id));
    if (!board)
      throw notFound(
        `Board ${id} does not exist or you do not have permission to see it.`
      );
    return board;
  }
}

/**
 * Avatars live outside /rest, and Jira wants the same sign-in for them. One
 * a person chose names its owner; the built-in ones carry only an avatar ID.
 */
@Controller("sim/jira/secure")
@UseGuards(new SimTokenGuard("jira"))
export class SimJiraAvatarController {
  @Get("useravatar")
  @Header("Content-Type", "image/svg+xml")
  avatar(@Query("ownerId") ownerId?: string) {
    if (!ownerId) return simAvatarSvg(null);
    const owner = jiraAccounts().find(
      (person) => simJiraKey(person.jira.username) === ownerId
    );
    if (!owner) throw notFound("Avatar does not exist");
    return simAvatarSvg(owner.name);
  }
}
