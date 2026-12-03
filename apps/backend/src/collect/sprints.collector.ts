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
  JIRA_ISSUE_FIELDS,
  type JiraBoard,
  type JiraIssue,
} from "../integrations/jira/jira.schemas";
import { PARALLEL, type Collected, type Collector } from "./collector";
import { mapLimit, ProblemLog, toIso } from "./helpers";
import { IssueLookupService, statusCategoryOf } from "./issue-lookup.service";
import { JiraLinks } from "./jira-links";
import type { SprintsSnapshot } from "./snapshots";
import type { Workspace } from "./workspace";

/** Jira's custom fields have a different ID on every instance. */
type CustomFields = { points: string | null; flagged: string | null };

const FIELDS_CACHE_MS = 60 * 60_000;
/** At most this many boards of one Jira project are read. */
const MAX_BOARDS = 3;
const OPEN_ISSUES_JQL = "statusCategory != Done ORDER BY updated DESC";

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
 * their issues, the sprints dated ahead, and the open issues of boards or
 * projects that have no sprints.
 */
@Injectable()
export class SprintsCollector implements Collector<SprintsSnapshot> {
  private customFields: { at: number; fields: CustomFields } | null = null;

  constructor(
    private readonly jira: JiraClient,
    private readonly links: JiraLinks,
    private readonly issues: IssueLookupService
  ) {}

  async collect(workspace: Workspace): Promise<Collected<SprintsSnapshot>> {
    const log = new ProblemLog();
    const sources = workspace.projects.flatMap((project) =>
      project.jiraSources.map((source) => ({ project, source }))
    );
    const fields =
      sources.length > 0
        ? await this.findCustomFields(log)
        : { points: null, flagged: null };

    const work = await mapLimit(sources, PARALLEL, async ({ source }) =>
      this.readSource(log, source, fields)
    );

    return {
      data: {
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
    if (
      this.customFields &&
      Date.now() - this.customFields.at < FIELDS_CACHE_MS
    ) {
      return this.customFields.fields;
    }
    const list = await log.attempt("jira", "Jira's field list", () =>
      this.jira.listFields()
    );
    if (!list.ok) return { points: null, flagged: null };
    const byName = (name: RegExp) =>
      list.value.data.find((field) => field.custom && name.test(field.name))
        ?.id ?? null;
    const fields = {
      points: byName(/^story points?$/i) ?? byName(/story point/i),
      flagged: byName(/^flagged$/i),
    };
    this.customFields = { at: Date.now(), fields };
    return fields;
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
      result.openIssues = open.value.issues.map((issue) =>
        this.toSprintIssue(issue, fields)
      );
      return result;
    }

    for (const board of boards) {
      const read = await this.readBoard(log, board, fields);
      if (typeof read === "string") result.problem ??= read;
      else result.boards.push(read);
    }
    return result;
  }

  private async readBoard(
    log: ProblemLog,
    board: JiraBoard,
    fields: CustomFields
  ): Promise<SourceBoard | string> {
    const base: SourceBoard = {
      boardId: board.id,
      boardName: board.name,
      boardType: board.type,
      activeSprints: [],
      upcomingSprints: [],
      openIssues: [],
    };
    const subject = `Board ${board.name}`;

    if (board.type !== "scrum") {
      const open = await log.attempt("jira", subject, () =>
        this.jira.listBoardIssues(board.id, {
          jql: OPEN_ISSUES_JQL,
          maxResults: 200,
        })
      );
      if (!open.ok) return open.message;
      this.issues.remember(open.value.data.issues);
      return {
        ...base,
        openIssues: open.value.data.issues.map((issue) =>
          this.toSprintIssue(issue, fields)
        ),
      };
    }

    const sprints = await log.attempt("jira", subject, () =>
      this.jira.listSprints(board.id, { state: "active,future" })
    );
    if (!sprints.ok) return sprints.message;

    for (const sprint of sprints.value.data.values) {
      if (sprint.state !== "active") {
        base.upcomingSprints.push({
          id: sprint.id,
          name: sprint.name,
          startDate: toIso(sprint.startDate),
          endDate: toIso(sprint.endDate),
        });
        continue;
      }
      const found = await log.attempt("jira", `Sprint ${sprint.name}`, () =>
        this.jira.searchAllIssues({
          jql: `sprint = ${sprint.id}`,
          fields: this.fieldList(fields),
          withChangelog: true,
          limit: 300,
        })
      );
      if (!found.ok) return found.message;
      this.issues.remember(found.value.issues);
      const issues = found.value.issues.map((issue) =>
        this.toSprintIssue(issue, fields)
      );
      const active: Sprint = {
        id: sprint.id,
        name: sprint.name,
        state: sprint.state,
        startDate: toIso(sprint.startDate),
        endDate: toIso(sprint.endDate),
        goal: sprint.goal?.trim() ? sprint.goal : null,
        issues,
        issueTally: tally(issues, () => 1),
        pointTally: issues.some((issue) => issue.points !== null)
          ? tally(issues, (issue) => issue.points ?? 0)
          : null,
      };
      base.activeSprints.push(active);
    }
    return base;
  }

  private fieldList(fields: CustomFields): string[] {
    return [
      ...JIRA_ISSUE_FIELDS,
      ...(fields.points ? [fields.points] : []),
      ...(fields.flagged ? [fields.flagged] : []),
    ];
  }

  private toSprintIssue(issue: JiraIssue, custom: CustomFields): SprintIssue {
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
