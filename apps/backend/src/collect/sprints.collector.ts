import { Injectable } from "@nestjs/common";

import type {
  JiraSourceWork,
  SourceBoard,
  Sprint,
  SprintIssue,
  Tally,
} from "@teamwise/contracts";

import { JiraClient } from "../integrations/jira/jira.client";
import {
  JIRA_WORK_FIELDS,
  type JiraBoard,
  type JiraIssue,
} from "../integrations/jira/jira.schemas";
import { PARALLEL, type Collected, type Collector } from "./collector";
import { mapLimit, ProblemLog, toIso } from "./helpers";
import { IssueLookupService, statusCategoryOf } from "./issue-lookup.service";
import {
  JiraFields,
  NO_CUSTOM_FIELDS,
  type JiraCustomFields as CustomFields,
} from "./jira-fields";
import { JiraLinks } from "./jira-links";
import type { SprintsSnapshot } from "./snapshots";
import type { Workspace } from "./workspace";

/** At most this many boards of one Jira project are read. */
const MAX_BOARDS = 3;
const OPEN_ISSUES_JQL = "statusCategory != Done ORDER BY updated DESC";
/** At most this many issues of one Backlog are read, from its top. */
const BACKLOG_LIMIT = 200;
/** At most this many Sub-tasks are asked for by key for one list. */
const MAX_MISSING_SUBTASKS = 400;
const KEYS_PER_SEARCH = 40;

/** Issues that stand on their own: everything but Sub-tasks. */
const notSubtasks = (issues: SprintIssue[]) =>
  issues.filter((issue) => issue.parentKey === null);

export function tally(
  issues: SprintIssue[],
  weight: (issue: SprintIssue) => number
): Tally {
  const result: Tally = { todo: 0, inProgress: 0, done: 0 };
  for (const issue of issues) {
    const bucket =
      issue.statusCategory === "todo"
        ? "todo"
        : issue.statusCategory === "done"
          ? "done"
          : "inProgress";
    result[bucket] += weight(issue);
  }
  return result;
}

/**
 * The work in every Jira Source: the active sprints of its scrum boards with
 * their issues, the sprints ahead with what is planned into them, each
 * board's Backlog, and the open issues of boards or projects that have no
 * sprints. Sub-tasks come with their parents.
 */
@Injectable()
export class SprintsCollector implements Collector<SprintsSnapshot> {
  constructor(
    private readonly jira: JiraClient,
    private readonly links: JiraLinks,
    private readonly issues: IssueLookupService,
    private readonly customFields: JiraFields
  ) {}

  async collect(workspace: Workspace): Promise<Collected<SprintsSnapshot>> {
    const log = new ProblemLog();
    const sources = workspace.projects.flatMap((project) =>
      project.jiraSources.map((source) => ({ project, source }))
    );
    const fields =
      sources.length > 0 ? await this.findCustomFields(log) : NO_CUSTOM_FIELDS;

    const work = await mapLimit(sources, PARALLEL, async ({ source }) =>
      this.readSource(log, source, fields)
    );

    return {
      data: {
        qaField: fields.qa?.name ?? null,
        projects: workspace.projects.map((project) => ({
          projectId: project.id,
          sources: sources
            .map((entry, index) => ({ entry, work: work[index]! }))
            .filter(({ entry }) => entry.project.id === project.id)
            .map(({ work: sourceWork }) => sourceWork),
        })),
      },
      problems: log.problems,
      outage: log.outage,
    };
  }

  private async findCustomFields(log: ProblemLog): Promise<CustomFields> {
    const found = await log.attempt("jira", "Jira's field list", () =>
      this.customFields.find()
    );
    return found.ok ? found.value : NO_CUSTOM_FIELDS;
  }

  private async readSource(
    log: ProblemLog,
    source: Workspace["projects"][number]["jiraSources"][number],
    fields: CustomFields
  ): Promise<JiraSourceWork> {
    const result: JiraSourceWork = {
      jiraSourceId: source.id,
      kind: source.kind,
      externalId: source.externalId,
      name: source.name,
      boards: [],
      openIssues: [],
      problem: null,
    };
    const subject = `Jira Source ${source.externalId}`;

    let boards: JiraBoard[];
    if (source.kind === "BOARD") {
      const board = await log.attempt("jira", subject, () =>
        this.jira.getBoard(source.externalId)
      );
      if (!board.ok) return { ...result, problem: board.message };
      boards = [board.value.data];
    } else {
      const list = await log.attempt("jira", subject, () =>
        this.jira.listBoards({ projectKeyOrId: source.externalId })
      );
      if (!list.ok) return { ...result, problem: list.message };
      // Scrum boards first: they are the ones with sprints.
      boards = [...list.value.data.values]
        .sort((a, b) => Number(b.type === "scrum") - Number(a.type === "scrum"))
        .slice(0, MAX_BOARDS);
    }

    if (boards.length === 0) {
      const open = await log.attempt("jira", subject, () =>
        this.jira.searchAllIssues({
          jql: `project = "${source.externalId}" AND ${OPEN_ISSUES_JQL}`,
          fields: this.fieldList(fields),
          limit: 200,
        })
      );
      if (!open.ok) return { ...result, problem: open.message };
      this.issues.remember(open.value.issues);
      result.openIssues = this.toSprintIssues(open.value.issues, fields);
      return result;
    }

    // Jira lists a sprint under every board whose filter can see it, so
    // two boards of one project usually share their sprint. It is read
    // once, under the first board that has it.
    const sprintsRead = new Set<number>();
    for (const board of boards) {
      const read = await this.readBoard(log, board, fields, sprintsRead);
      if (typeof read === "string") result.problem ??= read;
      else if (read) result.boards.push(read);
    }
    return result;
  }

  private async readBoard(
    log: ProblemLog,
    board: JiraBoard,
    fields: CustomFields,
    sprintsRead: Set<number>
  ): Promise<SourceBoard | string | null> {
    const base: SourceBoard = {
      boardId: board.id,
      boardName: board.name,
      boardType: board.type,
      activeSprints: [],
      upcomingSprints: [],
      openIssues: [],
      backlog: [],
      backlogTotal: 0,
    };
    const subject = `Board ${board.name}`;

    if (board.type !== "scrum") {
      const open = await log.attempt("jira", subject, () =>
        this.jira.listBoardIssues(board.id, {
          jql: OPEN_ISSUES_JQL,
          maxResults: 200,
          fields: this.fieldList(fields),
        })
      );
      if (!open.ok) return open.message;
      this.issues.remember(open.value.data.issues);
      return {
        ...base,
        openIssues: this.toSprintIssues(open.value.data.issues, fields),
      };
    }

    const sprints = await log.attempt("jira", subject, () =>
      this.jira.listSprints(board.id, { state: "active,future" })
    );
    if (!sprints.ok) return sprints.message;

    const listed = sprints.value.data.values;
    const own = listed.filter((sprint) => !sprintsRead.has(sprint.id));
    // A board with nothing but sprints already shown has nothing to add.
    if (listed.length > 0 && own.length === 0) return null;

    for (const sprint of own) {
      sprintsRead.add(sprint.id);
      const active = sprint.state === "active";
      const subject = `Sprint ${sprint.name}`;
      const found = await log.attempt("jira", subject, () =>
        this.jira.searchAllIssues({
          jql: `sprint = ${sprint.id}`,
          fields: this.fieldList(fields),
          // The history is what "stalled" is read from: only running work.
          withChangelog: active,
          limit: 300,
        })
      );
      if (!found.ok) return found.message;
      const issues = await this.withSubtasks(
        log,
        subject,
        found.value.issues,
        fields,
        active
      );
      if (!active) {
        base.upcomingSprints.push({
          id: sprint.id,
          name: sprint.name,
          startDate: toIso(sprint.startDate),
          endDate: toIso(sprint.endDate),
          issues,
        });
        continue;
      }
      const counted = notSubtasks(issues);
      base.activeSprints.push({
        id: sprint.id,
        name: sprint.name,
        state: sprint.state,
        startDate: toIso(sprint.startDate),
        endDate: toIso(sprint.endDate),
        goal: sprint.goal?.trim() ? sprint.goal : null,
        issues,
        issueTally: tally(counted, () => 1),
        pointTally: counted.some((issue) => issue.points !== null)
          ? tally(counted, (issue) => issue.points ?? 0)
          : null,
      } satisfies Sprint);
    }

    // A Backlog that cannot be read is named among the problems; the
    // sprints above are still worth showing.
    const backlogOf = `Backlog of ${board.name}`;
    const backlog = await log.attempt("jira", backlogOf, () =>
      this.jira.readBacklog(board.id, {
        fields: this.fieldList(fields),
        limit: BACKLOG_LIMIT,
      })
    );
    if (backlog.ok) {
      base.backlog = await this.withSubtasks(
        log,
        backlogOf,
        backlog.value.issues,
        fields,
        false
      );
      base.backlogTotal = Math.max(
        backlog.value.total,
        backlog.value.issues.length
      );
    }
    return base;
  }

  /**
   * The issues of one list as teamwise shows them, with the Sub-tasks their
   * parents name. Jira hands a sprint's Sub-tasks back with the sprint, but
   * a Backlog lists parents only, so the ones not in the list are asked for
   * by key.
   */
  private async withSubtasks(
    log: ProblemLog,
    subject: string,
    listed: JiraIssue[],
    fields: CustomFields,
    withChangelog: boolean
  ): Promise<SprintIssue[]> {
    this.issues.remember(listed);
    const have = new Set(listed.map((issue) => issue.key));
    const missing = [
      ...new Set(
        listed.flatMap((issue) =>
          (issue.fields.subtasks ?? []).map((subtask) => subtask.key)
        )
      ),
    ]
      .filter((key) => !have.has(key))
      .slice(0, MAX_MISSING_SUBTASKS);

    const all = [...listed];
    for (let start = 0; start < missing.length; start += KEYS_PER_SEARCH) {
      const keys = missing.slice(start, start + KEYS_PER_SEARCH);
      const found = await log.attempt("jira", `Sub-tasks in ${subject}`, () =>
        this.jira.searchAllIssues({
          jql: `key in (${keys.join(", ")})`,
          fields: this.fieldList(fields),
          withChangelog,
          limit: keys.length,
        })
      );
      // Without them the parents still show, only with nothing under them.
      if (!found.ok) break;
      this.issues.remember(found.value.issues);
      all.push(...found.value.issues);
    }
    return this.toSprintIssues(all, fields);
  }

  private toSprintIssues(
    issues: JiraIssue[],
    fields: CustomFields
  ): SprintIssue[] {
    // A Sub-task names its parent; so does the parent's own list, which is
    // the one to go by when Jira leaves `parent` out.
    const parentOf = new Map(
      issues.flatMap((issue) =>
        (issue.fields.subtasks ?? []).map(
          (subtask) => [subtask.key, issue.key] as const
        )
      )
    );
    return issues.map((issue) =>
      this.toSprintIssue(
        issue,
        fields,
        issue.fields.parent?.key ?? parentOf.get(issue.key) ?? null
      )
    );
  }

  private fieldList(fields: CustomFields): string[] {
    return [
      ...JIRA_WORK_FIELDS,
      ...(fields.points ? [fields.points] : []),
      ...(fields.flagged ? [fields.flagged] : []),
      ...(fields.qa ? [fields.qa.id] : []),
    ];
  }

  private toSprintIssue(
    issue: JiraIssue,
    custom: CustomFields,
    parentKey: string | null
  ): SprintIssue {
    const { fields } = issue;
    const status = fields.status?.name ?? "Unknown";
    const text = (value: unknown) =>
      typeof value === "string" && value ? value : null;
    const lastChange = (issue.changelog?.histories ?? [])
      .flatMap((history) => {
        const item = history.items.find((entry) => entry.field === "status");
        const at = toIso(history.created);
        return item && at
          ? [
              {
                at,
                from: text(item.fromString),
                // Read by name: "toString" would otherwise be the method.
                to: text((item as Record<string, unknown>)["toString"]),
                by: history.author?.displayName ?? history.author?.name ?? null,
              },
            ]
          : [];
      })
      .sort((a, b) => a.at.localeCompare(b.at))
      .at(-1);
    const statusChange = lastChange?.at;
    const points = custom.points ? fields[custom.points] : null;
    const flag = custom.flagged ? fields[custom.flagged] : null;
    const flagged = Array.isArray(flag) ? flag.length > 0 : Boolean(flag);
    // A field for several people shows its first; one is the usual case.
    const qaValue: unknown = custom.qa ? fields[custom.qa.id] : null;
    const qa = personOf(Array.isArray(qaValue) ? qaValue[0] : qaValue);
    return {
      key: issue.key,
      url: this.links.issue(issue.key),
      summary: fields.summary ?? issue.key,
      type: fields.issuetype?.name ?? null,
      status,
      statusCategory: statusCategoryOf(fields.status),
      priority: fields.priority?.name ?? null,
      assignee: fields.assignee
        ? {
            username: fields.assignee.name ?? null,
            displayName:
              fields.assignee.displayName ?? fields.assignee.name ?? "Someone",
          }
        : null,
      memberId: null,
      placeholder: null,
      qa,
      qaMemberId: null,
      parentKey,
      links: (fields.issuelinks ?? []).flatMap((link) => {
        const other = link.outwardIssue ?? link.inwardIssue;
        if (!other) return [];
        const status = other.fields?.status ?? null;
        return [
          {
            relation:
              (link.outwardIssue ? link.type?.outward : link.type?.inward) ??
              link.type?.name ??
              "is linked to",
            key: other.key,
            url: this.links.issue(other.key),
            summary: other.fields?.summary ?? other.key,
            type: other.fields?.issuetype?.name ?? null,
            status: status?.name ?? null,
            statusCategory: status ? statusCategoryOf(status) : null,
          },
        ];
      }),
      points: typeof points === "number" ? points : null,
      updatedAt: toIso(fields.updated),
      // Without a change history, creation is the last known status change.
      statusChangedAt:
        statusChange ?? (issue.changelog ? toIso(fields.created) : null),
      lastStatusChange: lastChange
        ? {
            from: lastChange.from,
            to: lastChange.to ?? status,
            by: lastChange.by,
          }
        : null,
      dueDate: fields.duedate?.slice(0, 10) ?? null,
      fixVersions: (fields.fixVersions ?? []).map((version) => version.name),
      blocked: flagged || /block|imped/i.test(status),
      stalled: false,
    };
  }
}

/** A person as a Jira user field gives them, or null for anything else. */
function personOf(value: unknown): SprintIssue["qa"] {
  if (typeof value !== "object" || value === null) return null;
  const { name, displayName } = value as Record<string, unknown>;
  const username = typeof name === "string" && name ? name : null;
  const shown =
    typeof displayName === "string" && displayName ? displayName : username;
  return shown ? { username, displayName: shown } : null;
}
