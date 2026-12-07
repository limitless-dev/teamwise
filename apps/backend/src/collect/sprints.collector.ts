import { Injectable } from "@nestjs/common";

import {
  MAX_CLOSED_SPRINTS,
  RESOLVED_WEEKS,
  type JiraSourceWork,
  type SourceBoard,
  type Sprint,
  type SprintIssue,
  type Tally,
} from "@teamwise/contracts";

import { JiraClient } from "../integrations/jira/jira.client";
import {
  JIRA_PAST_FIELDS,
  JIRA_WORK_FIELDS,
  type JiraBoard,
  type JiraIssue,
} from "../integrations/jira/jira.schemas";
import { PARALLEL, type Collected, type Collector } from "./collector";
import { mapLimit, ProblemLog, toIso } from "./helpers";
import { IssueLookupService, statusCategoryOf } from "./issue-lookup.service";
import {
  inBoardOrder,
  JiraFields,
  NO_CUSTOM_FIELDS,
  type JiraCustomFields as CustomFields,
} from "./jira-fields";
import { JiraLinks } from "./jira-links";
import { SnapshotStore } from "./snapshot.store";
import {
  sprintsSnapshotSchema,
  type BoardHistory,
  type ClosedSprint,
  type PastIssue,
  type SprintsSnapshot,
} from "./snapshots";
import type { Workspace } from "./workspace";

/** At most this many boards of one Jira project are read. */
const MAX_BOARDS = 3;
const OPEN_ISSUES_JQL = "statusCategory != Done ORDER BY updated DESC";
/** At most this many issues of one Backlog are read, from its top. */
const BACKLOG_LIMIT = 200;
/** At most this many Sub-tasks are asked for by key for one list. */
const MAX_MISSING_SUBTASKS = 400;
const KEYS_PER_SEARCH = 40;
const RESOLVED_JQL = `resolved >= -${RESOLVED_WEEKS * 7}d ORDER BY resolved DESC`;
/** At most this many issues are read of one closed sprint, or as resolved. */
const PAST_LIMIT = 300;

/**
 * Names how a closed sprint is read: the fields asked for, and which of
 * Jira's fields holds the story points. A sprint kept from an earlier
 * collection is read again when this differs, so one read before the
 * points field was found does not stay without points. Raise the number
 * when what is read of a closed sprint changes.
 */
const pastReadAs = (fields: CustomFields) => `2:${fields.points ?? ""}`;

/** A closed sprint kept from an earlier collection is read again after this. */
const KEEP_PAST_MS = 7 * 86_400_000;

/**
 * Whether a closed sprint kept from an earlier collection still stands. It
 * hardly changes once closed, so it is not asked for at every refresh; but
 * issues are still reassigned and re-estimated afterwards, and a reading
 * that went wrong should not stay for good, so it is read again weekly.
 */
const isCurrent = (kept: ClosedSprint, fields: CustomFields) =>
  kept.readAs === pastReadAs(fields) &&
  kept.readAt !== null &&
  Date.now() - Date.parse(kept.readAt) < KEEP_PAST_MS;

type Source = Workspace["projects"][number]["jiraSources"][number];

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
 *
 * It also reads the past the Workload page stands on (ADR 0004): the last
 * closed sprints of each scrum board, and what was resolved lately on a
 * board without sprints. A closed sprint hardly changes, so one read in
 * the last week is taken from the snapshot instead of from Jira.
 */
@Injectable()
export class SprintsCollector implements Collector<SprintsSnapshot> {
  constructor(
    private readonly jira: JiraClient,
    private readonly links: JiraLinks,
    private readonly issues: IssueLookupService,
    private readonly customFields: JiraFields,
    private readonly snapshots: SnapshotStore
  ) {}

  async collect(workspace: Workspace): Promise<Collected<SprintsSnapshot>> {
    const log = new ProblemLog();
    const sources = workspace.projects.flatMap((project) =>
      project.jiraSources.map((source) => ({ project, source }))
    );
    const fields =
      sources.length > 0 ? await this.findCustomFields(log) : NO_CUSTOM_FIELDS;

    const remembered =
      sources.length > 0
        ? await this.closedSprintsRead()
        : new Map<number, ClosedSprint>();

    const read = await mapLimit(sources, PARALLEL, async ({ source }) =>
      this.readSource(log, source, fields, remembered)
    );

    return {
      data: {
        qaField: fields.qa?.name ?? null,
        projects: workspace.projects.map((project) => {
          const own = sources
            .map((entry, index) => ({ entry, ...read[index]! }))
            .filter(({ entry }) => entry.project.id === project.id);
          return {
            projectId: project.id,
            sources: own.map(({ work }) => work),
            history: own.flatMap(({ history }) => history),
          };
        }),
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

  /** The closed sprints the last collection stored, by sprint ID. */
  private async closedSprintsRead(): Promise<Map<number, ClosedSprint>> {
    const earlier = await this.snapshots.read("sprints", sprintsSnapshotSchema);
    return new Map(
      (earlier?.projects ?? []).flatMap((project) =>
        project.history.flatMap((board) =>
          board.closedSprints.map((sprint) => [sprint.id, sprint] as const)
        )
      )
    );
  }

  private async readSource(
    log: ProblemLog,
    source: Source,
    fields: CustomFields,
    remembered: ReadonlyMap<number, ClosedSprint>
  ): Promise<{ work: JiraSourceWork; history: BoardHistory[] }> {
    const history: BoardHistory[] = [];
    const work = await this.readWork(log, source, fields, remembered, history);
    return { work, history };
  }

  private async readWork(
    log: ProblemLog,
    source: Source,
    fields: CustomFields,
    remembered: ReadonlyMap<number, ClosedSprint>,
    history: BoardHistory[]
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
      const resolved = await log.attempt(
        "jira",
        `Resolved issues of ${source.externalId}`,
        () =>
          this.jira.searchAllIssues({
            jql: `project = "${source.externalId}" AND ${RESOLVED_JQL}`,
            fields: this.pastFields(fields),
            limit: PAST_LIMIT,
          })
      );
      history.push({
        jiraSourceId: source.id,
        boardId: null,
        boardName: source.name,
        closedSprints: [],
        resolved: resolved.ok
          ? resolved.value.issues.map((issue) => toPastIssue(issue, fields))
          : [],
        hasSprints: false,
      });
      return result;
    }

    // Jira lists a sprint under every board whose filter can see it, so
    // two boards of one project usually share their sprint. It is read
    // once, under the first board that has it.
    const sprintsRead = new Set<number>();
    for (const board of boards) {
      const read = await this.readBoard(log, board, fields, sprintsRead);
      if (typeof read === "string") result.problem ??= read;
      else if (read) {
        result.boards.push(read);
        history.push(
          await this.readPast(
            log,
            source,
            board,
            fields,
            remembered,
            sprintsRead
          )
        );
      }
    }
    return result;
  }

  /**
   * What is behind a board: its last closed sprints with the issues that
   * were in each, or, without sprints, what was resolved in the last weeks.
   * A part that cannot be read is named among the problems and left out;
   * the board's current work is shown all the same.
   */
  private async readPast(
    log: ProblemLog,
    source: Source,
    board: JiraBoard,
    fields: CustomFields,
    remembered: ReadonlyMap<number, ClosedSprint>,
    sprintsRead: Set<number>
  ): Promise<BoardHistory> {
    const past: BoardHistory = {
      jiraSourceId: source.id,
      boardId: board.id,
      boardName: board.name,
      closedSprints: [],
      resolved: [],
      hasSprints: board.type === "scrum",
    };

    if (!past.hasSprints) {
      const resolved = await log.attempt(
        "jira",
        `Resolved issues of ${board.name}`,
        () =>
          this.jira.listBoardIssues(board.id, {
            jql: RESOLVED_JQL,
            maxResults: PAST_LIMIT,
            fields: this.pastFields(fields),
          })
      );
      if (resolved.ok) {
        past.resolved = resolved.value.data.issues.map((issue) =>
          toPastIssue(issue, fields)
        );
      }
      return past;
    }

    const closed = await log.attempt(
      "jira",
      `Closed sprints of ${board.name}`,
      () => this.jira.listClosedSprints(board.id, MAX_CLOSED_SPRINTS)
    );
    if (!closed.ok) return past;

    for (const sprint of closed.value) {
      // Listed under another board of this Jira Source already.
      if (sprintsRead.has(sprint.id)) continue;
      sprintsRead.add(sprint.id);
      const kept = remembered.get(sprint.id);
      if (kept && isCurrent(kept, fields)) {
        past.closedSprints.push(kept);
        continue;
      }
      const found = await log.attempt("jira", `Sprint ${sprint.name}`, () =>
        this.jira.searchAllIssues({
          jql: `sprint = ${sprint.id}`,
          fields: this.pastFields(fields),
          limit: PAST_LIMIT,
        })
      );
      // Not remembered, so it is asked for again at the next collection.
      if (!found.ok) continue;
      const closedAt = toIso(sprint.completeDate ?? sprint.endDate);
      past.closedSprints.push({
        id: sprint.id,
        name: sprint.name,
        startDate: toIso(sprint.startDate),
        closedAt,
        issues: found.value.issues
          .filter((issue) => wasThereBy(issue, closedAt))
          .map((issue) => toPastIssue(issue, fields)),
        readAs: pastReadAs(fields),
        readAt: new Date().toISOString(),
      });
    }
    return past;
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
          // As the board ranks them: the order Jira shows the sprint in.
          jql: inBoardOrder(`sprint = ${sprint.id}`, fields),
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
          jql: inBoardOrder(`key in (${keys.join(", ")})`, fields),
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

  private pastFields(fields: CustomFields): string[] {
    return [...JIRA_PAST_FIELDS, ...(fields.points ? [fields.points] : [])];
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

/**
 * Whether an issue existed when a sprint closed. Jira finds a Sub-task
 * under every sprint its parent was in, one made yesterday included, so a
 * story Carried over would bring today's Sub-tasks into last month's sprint.
 */
function wasThereBy(issue: JiraIssue, closedAt: string | null): boolean {
  const created = toIso(issue.fields.created);
  return !created || !closedAt || created <= closedAt;
}

/** An issue of the past: who holds it and whether it is finished. */
function toPastIssue(issue: JiraIssue, custom: CustomFields): PastIssue {
  const { fields } = issue;
  const points = custom.points ? fields[custom.points] : null;
  return {
    key: issue.key,
    summary: fields.summary ?? issue.key,
    type: fields.issuetype?.name ?? null,
    parentKey: fields.parent?.key ?? null,
    assignee: fields.assignee
      ? {
          username: fields.assignee.name ?? null,
          displayName:
            fields.assignee.displayName ?? fields.assignee.name ?? "Someone",
        }
      : null,
    points: typeof points === "number" ? points : null,
    done: statusCategoryOf(fields.status) === "done",
    resolvedAt: toIso(fields.resolutiondate),
  };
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
