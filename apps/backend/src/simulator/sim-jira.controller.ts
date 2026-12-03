import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpException,
  HttpStatus,
  Param,
  Post,
  Put,
  Query,
  UseGuards,
} from "@nestjs/common";

import {
  SIM_JIRA,
  SIM_JIRA_STATUSES,
  SIM_ME,
  SIM_ME_JIRA_REF,
  simJiraPerson,
  type SimJiraIssue,
} from "./fixtures/world";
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
 * rest (including ORDER BY).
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
  const sprint = /sprint\s*=\s*(\d+)/.exec(text)?.[1];
  if (sprint && issue.sprint !== Number(sprint)) return false;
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

function toIssue(issue: SimJiraIssue, withChangelog: boolean) {
  const status = statusOf(issue.status);
  return {
    id: issue.key.replace(/\D/g, "").padStart(5, "1"),
    key: issue.key,
    self: `https://jira.example.invalid/rest/api/2/issue/${issue.key}`,
    fields: {
      summary: issue.summary,
      created: issue.created,
      updated: issue.updated,
      status: {
        id: status.id,
        name: status.name,
        statusCategory: { key: status.category, name: status.category },
      },
      issuetype: { name: issue.type },
      assignee: issue.assignee,
      priority: { name: issue.priority },
      duedate: issue.due,
      labels: [],
      fixVersions: issue.fixVersion
        ? [{ id: `v-${issue.fixVersion}`, name: issue.fixVersion }]
        : [],
      customfield_10106: issue.points,
      customfield_10200: issue.flagged ? [{ value: "Impediment" }] : null,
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
  within: SimJiraIssue[] = SIM_JIRA.issues
) {
  rejectUnknownKeys(jql);
  const matches = within.filter((issue) => matchesJql(issue, jql));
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

/** Simulated Jira Server / Data Center: /rest/api/2 and /rest/agile/1.0. */
@Controller("sim/jira/rest")
@UseGuards(new SimTokenGuard("jira"))
export class SimJiraController {
  @Get("api/2/serverInfo")
  serverInfo() {
    return { ...SIM_JIRA.serverInfo, serverTime: new Date().toISOString() };
  }

  @Get("api/2/myself")
  myself() {
    return {
      ...SIM_ME.jira,
      active: true,
      timeZone: "UTC",
      avatarUrls: { "48x48": "https://jira.example.invalid/avatar/lead.png" },
    };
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
    return project;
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
  sprints(@Param("id") id: string, @Query("state") state?: string) {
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
      )
    );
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
