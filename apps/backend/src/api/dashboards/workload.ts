import {
  placeholderTest,
  RESOLVED_WEEKS,
  type BoardOutcomes,
  type JiraSourceWork,
  type MergeRequest,
  type Outcome,
  type PersonPast,
  type SprintIssue,
  type Tally,
  type ThresholdSettings,
  type WorkloadIssue,
  type WorkloadPerson,
  type WorkloadView,
} from "@teamwise/contracts";

import type {
  BoardHistory,
  ClosedSprint,
  PastIssue,
} from "../../collect/snapshots";
import { tally } from "../../collect/sprints.collector";
import type {
  Workspace,
  WorkspaceMember,
  WorkspaceProject,
} from "../../collect/workspace";
import { assigneeOf, qaOf, sameHolder, type Holder } from "./sprint-enrichment";

const WEEK_MS = 7 * 86_400_000;

/** A Usual is not said of fewer closed sprints than this. */
const FEWEST_SPRINTS = 2;
/** Nor is anyone marked for holding fewer issues than this over their Usual. */
const FEWEST_OVER = 2;

/** One Project's current work and what is behind it. */
export type ProjectWork = {
  project: WorkspaceProject;
  /** Enriched, each board and sprint once. */
  sources: JiraSourceWork[];
  /** Each board and each closed sprint once. */
  past: BoardHistory[];
};

/**
 * Shows each board's past and each closed sprint of a Project once: a board
 * can be reached through two Jira Sources, and Jira lists a sprint under
 * every board that can see it. The first place either turns up keeps it.
 */
export function pastWithoutRepeats(history: BoardHistory[]): BoardHistory[] {
  const boardsSeen = new Set<number>();
  const sprintsSeen = new Set<number>();
  return history.flatMap((board) => {
    if (board.boardId !== null) {
      if (boardsSeen.has(board.boardId)) return [];
      boardsSeen.add(board.boardId);
    }
    return [
      {
        ...board,
        closedSprints: board.closedSprints.filter((sprint) => {
          if (sprintsSeen.has(sprint.id)) return false;
          sprintsSeen.add(sprint.id);
          return true;
        }),
      },
    ];
  });
}

/**
 * Whether an issue of a closed sprint was finished in it. Jira's resolution
 * date decides where there is one. A workflow that sets none leaves only
 * what the issue is now: done, and in no sprint after this one.
 */
export function finishedIn(
  issue: Pick<PastIssue, "done" | "resolvedAt">,
  closedAt: string | null,
  inLaterSprint: boolean
): boolean {
  if (issue.resolvedAt && closedAt) {
    return Date.parse(issue.resolvedAt) <= Date.parse(closedAt);
  }
  return issue.done && !inLaterSprint;
}

/**
 * A person's Usual on one board: how many issues they held per sprint over
 * the last `usualSprints` closed sprints, counted from the first of those
 * they held anything in, so the sprints before someone joined do not pull
 * it down. Null with too few sprints to say. `counted` names the sprints
 * averaged over, by position.
 */
export function usualOf(
  held: number[],
  usualSprints: number
): { usual: number | null; counted: Set<number> } {
  const from = Math.max(0, held.length - usualSprints);
  const first = held.findIndex((count, index) => index >= from && count > 0);
  const counted = new Set<number>();
  if (first === -1) return { usual: null, counted };
  for (let index = first; index < held.length; index += 1) counted.add(index);
  if (counted.size < FEWEST_SPRINTS) return { usual: null, counted };
  const total = [...counted].reduce((sum, index) => sum + held[index]!, 0);
  return { usual: Math.round((total / counted.size) * 10) / 10, counted };
}

/** Marked when well above the Usual, and by more than an issue's chance. */
export function isAboveUsual(
  held: number | null,
  usual: number | null,
  aboveUsualPercent: number
): boolean {
  return (
    held !== null &&
    usual !== null &&
    usual > 0 &&
    held >= (usual * aboveUsualPercent) / 100 &&
    held - usual >= FEWEST_OVER
  );
}

const personId = (who: Holder) => who.memberId ?? `name:${who.displayName}`;

const closedTime = (sprint: ClosedSprint) =>
  sprint.closedAt ? Date.parse(sprint.closedAt) : 0;

/** Oldest first, the order a past is read in. */
const oldestFirst = (sprints: ClosedSprint[]) =>
  [...sprints].sort((a, b) => closedTime(a) - closedTime(b) || a.id - b.id);

const NO_OUTCOME: Outcome = {
  finished: 0,
  carriedOver: 0,
  finishedPoints: null,
  carriedOverPoints: null,
};

/**
 * The Workload page (ADR 0004): what each person holds across every
 * Project beside their own Usual, what the next sprint already gives them,
 * and what each Team and Project finished and Carried over, period by
 * period. A person's past says only how much they held; what was finished
 * is counted for Teams and Projects alone.
 */
export function buildWorkload({
  workspace,
  work,
  openMergeRequests,
  thresholds,
  placeholders,
  now = Date.now(),
}: {
  workspace: Workspace;
  work: ProjectWork[];
  openMergeRequests: MergeRequest[];
  thresholds: Pick<ThresholdSettings, "usualSprints" | "aboveUsualPercent">;
  placeholders: ReadonlyArray<string>;
  now?: number;
}): Pick<WorkloadView, "people" | "unassigned" | "outcomes" | "projects"> {
  const memberById = new Map(workspace.members.map((m) => [m.id, m]));
  const memberByJira = new Map(
    workspace.members
      .filter((member) => member.jiraUsername)
      .map((member) => [member.jiraUsername!.toLowerCase(), member])
  );
  const isPlaceholder = placeholderTest(placeholders);

  /** Who a past issue counts for. A Placeholder is nobody, as it is now. */
  const pastHolder = (issue: PastIssue): Holder | null => {
    const { assignee } = issue;
    if (!assignee || isPlaceholder(assignee.username)) return null;
    const member = assignee.username
      ? memberByJira.get(assignee.username.toLowerCase())
      : undefined;
    return {
      memberId: member?.id ?? null,
      displayName: member?.displayName ?? assignee.displayName,
    };
  };

  // How many closed sprints each issue has been through.
  const carried = new Map<string, number>();
  for (const { past } of work) {
    for (const board of past) {
      for (const sprint of board.closedSprints) {
        for (const issue of sprint.issues) {
          carried.set(issue.key, (carried.get(issue.key) ?? 0) + 1);
        }
      }
    }
  }

  // ── Where every current and planned issue sits ──────────────────────────
  const current = new Map<string, WorkloadIssue>();
  const planned = new Map<string, WorkloadIssue>();
  /** By board: the issues of its active sprints. Absent: none is active. */
  const activeByBoard = new Map<number, WorkloadIssue[]>();
  /** By Project: the keys in a sprint that is active or ahead. */
  const laterByProject = new Map<string, Set<string>>();

  for (const { project, sources } of work) {
    const later = new Set<string>();
    laterByProject.set(project.id, later);
    const place = (
      issue: SprintIssue,
      sprint: WorkloadIssue["sprint"]
    ): WorkloadIssue => ({
      ...issue,
      projectId: project.id,
      projectName: project.name,
      sprint,
      carriedOver: carried.get(issue.key) ?? 0,
    });
    const hold = (issue: WorkloadIssue) => {
      if (!current.has(issue.key)) current.set(issue.key, issue);
    };
    for (const source of sources) {
      for (const issue of source.openIssues) hold(place(issue, null));
      for (const board of source.boards) {
        for (const issue of board.openIssues) hold(place(issue, null));
        for (const sprint of board.activeSprints) {
          const placed = sprint.issues.map((issue) =>
            place(issue, { id: sprint.id, name: sprint.name })
          );
          activeByBoard.set(board.boardId, [
            ...(activeByBoard.get(board.boardId) ?? []),
            ...placed,
          ]);
          for (const issue of placed) {
            hold(issue);
            later.add(issue.key);
          }
        }
        for (const sprint of board.upcomingSprints) {
          for (const issue of sprint.issues) later.add(issue.key);
        }
        // "Next" is the one sprint after the active one, not all those ahead.
        const next = board.upcomingSprints[0];
        for (const issue of next?.issues ?? []) {
          if (issue.statusCategory === "done" || planned.has(issue.key)) {
            continue;
          }
          planned.set(
            issue.key,
            place(issue, { id: next!.id, name: next!.name })
          );
        }
      }
    }
  }
  const currentIssues = [...current.values()];
  const plannedIssues = [...planned.values()];

  // ── Who is on the page ───────────────────────────────────────────────────
  // Every Member of a Team, and anyone else who holds, tests or has planned
  // work in a Project.
  const people = new Map<string, Holder>();
  for (const project of workspace.projects) {
    for (const team of project.teams) {
      for (const memberId of team.memberIds) {
        const member = memberById.get(memberId);
        if (member) {
          people.set(member.id, {
            memberId: member.id,
            displayName: member.displayName,
          });
        }
      }
    }
  }
  for (const issue of [...currentIssues, ...plannedIssues]) {
    for (const holder of [assigneeOf(issue), qaOf(issue)]) {
      if (!holder) continue;
      const member = holder.memberId ? memberById.get(holder.memberId) : null;
      const who: Holder = member
        ? { memberId: member.id, displayName: member.displayName }
        : { memberId: null, displayName: holder.displayName };
      if (!people.has(personId(who))) people.set(personId(who), who);
    }
  }

  const pastOf = (who: Holder): PersonPast[] =>
    work.flatMap(({ project, past }) =>
      past.flatMap((board): PersonPast[] => {
        if (board.boardId === null || board.closedSprints.length === 0) {
          return [];
        }
        const sprints = oldestFirst(board.closedSprints);
        const held = sprints.map(
          (sprint) =>
            sprint.issues.filter((issue) => sameHolder(pastHolder(issue), who))
              .length
        );
        const active = activeByBoard.get(board.boardId);
        const heldNow = active
          ? active.filter((issue) => sameHolder(assigneeOf(issue), who)).length
          : null;
        if (held.every((count) => count === 0) && !heldNow) return [];
        const { usual, counted } = usualOf(held, thresholds.usualSprints);
        return [
          {
            projectId: project.id,
            projectName: project.name,
            boardId: board.boardId,
            boardName: board.boardName,
            sprints: sprints.map((sprint, index) => ({
              id: sprint.id,
              name: sprint.name,
              closedAt: sprint.closedAt,
              held: held[index]!,
              counted: counted.has(index),
            })),
            usual,
            heldNow,
          },
        ];
      })
    );

  const personOf = (who: Holder): WorkloadPerson => {
    const member: WorkspaceMember | null = who.memberId
      ? (memberById.get(who.memberId) ?? null)
      : null;
    const own = currentIssues.filter((issue) =>
      sameHolder(assigneeOf(issue), who)
    );
    const open = own.filter((issue) => issue.statusCategory !== "done");
    const toTest = currentIssues.filter(
      (issue) => issue.statusCategory !== "done" && sameHolder(qaOf(issue), who)
    );
    const plannedNext = plannedIssues.filter((issue) =>
      sameHolder(assigneeOf(issue), who)
    );
    const pointTally: Tally | null = own.some((issue) => issue.points !== null)
      ? tally(own, (issue) => issue.points ?? 0)
      : null;
    const gitlab = member?.gitlabUsername?.toLowerCase();

    const past = pastOf(who);
    // Like with like: only the boards that have both a Usual and a sprint
    // under way are added up and set beside each other.
    const comparable = past.filter(
      (row) => row.usual !== null && row.heldNow !== null
    );
    const usual =
      comparable.length > 0
        ? Math.round(
            comparable.reduce((sum, row) => sum + row.usual!, 0) * 10
          ) / 10
        : null;
    const held =
      comparable.length > 0
        ? comparable.reduce((sum, row) => sum + row.heldNow!, 0)
        : null;

    const teams = workspace.projects.flatMap((project) =>
      project.teams
        .filter((team) => member && team.memberIds.includes(member.id))
        .map((team) => ({ projectId: project.id, teamId: team.id }))
    );
    const projectIds = new Set([
      ...teams.map((team) => team.projectId),
      ...[...own, ...toTest, ...plannedNext].map((issue) => issue.projectId),
    ]);

    return {
      id: personId(who),
      memberId: member?.id ?? null,
      displayName: who.displayName,
      jiraUsername:
        member?.jiraUsername ??
        own.find((issue) => issue.assignee?.username)?.assignee?.username ??
        null,
      gitlabUsername: member?.gitlabUsername ?? null,
      // In the order the Projects are set up.
      projectIds: workspace.projects
        .map((project) => project.id)
        .filter((id) => projectIds.has(id)),
      teamIds: teams.map((team) => team.teamId),
      issueTally: tally(own, () => 1),
      pointTally,
      issues: own,
      toTest,
      plannedNext,
      stalledIssues: open.filter((issue) => issue.stalled).length,
      blockedIssues: open.filter((issue) => issue.blocked).length,
      openMergeRequests: gitlab
        ? openMergeRequests.filter(
            (mr) => mr.author?.username.toLowerCase() === gitlab
          ).length
        : 0,
      reviewsWaiting: gitlab
        ? openMergeRequests.filter(
            (mr) =>
              !mr.draft &&
              mr.reviewers.some((r) => r.username.toLowerCase() === gitlab)
          ).length
        : 0,
      held,
      usual,
      aboveUsual: isAboveUsual(held, usual, thresholds.aboveUsualPercent),
      past,
    };
  };

  const openOf = (person: WorkloadPerson) =>
    person.issueTally.todo + person.issueTally.inProgress;

  // ── What Teams and Projects finished ────────────────────────────────────
  const outcomes = work.flatMap(({ project, past }) => {
    const inATeam = new Set(project.teams.flatMap((team) => team.memberIds));
    /** The rows an issue is counted in, by position: 0 is the whole Project. */
    const rowsOf = (issue: PastIssue): number[] => {
      const holder = pastHolder(issue);
      const rows = [0];
      if (!holder) return rows;
      project.teams.forEach((team, index) => {
        if (holder.memberId && team.memberIds.includes(holder.memberId)) {
          rows.push(index + 1);
        }
      });
      if (!holder.memberId || !inATeam.has(holder.memberId)) {
        rows.push(project.teams.length + 1);
      }
      return rows;
    };
    const names = [
      project.name,
      ...project.teams.map((team) => team.name),
      project.teams.length > 0 ? "Not in a Team" : "People",
    ];

    return past.map((board): BoardOutcomes => {
      // Sub-tasks are parts of a story: a sprint's outcome counts parents,
      // as its tally does.
      const parents = (issues: PastIssue[]) =>
        issues.filter((issue) => issue.parentKey === null);
      const sprints = oldestFirst(board.closedSprints);
      const hasPoints = [
        ...sprints.flatMap((sprint) => sprint.issues),
        ...board.resolved,
      ].some((issue) => issue.parentKey === null && issue.points !== null);
      const empty = (weekly: boolean): Outcome => ({
        ...NO_OUTCOME,
        carriedOver: weekly ? null : 0,
        finishedPoints: hasPoints ? 0 : null,
        carriedOverPoints: hasPoints && !weekly ? 0 : null,
      });
      const add = (outcome: Outcome, issue: PastIssue, finished: boolean) => {
        const points = issue.points ?? 0;
        if (finished) {
          outcome.finished += 1;
          if (outcome.finishedPoints !== null) outcome.finishedPoints += points;
        } else if (outcome.carriedOver !== null) {
          outcome.carriedOver += 1;
          if (outcome.carriedOverPoints !== null) {
            outcome.carriedOverPoints += points;
          }
        }
      };

      let periods: BoardOutcomes["periods"];
      let counts: Outcome[][];
      if (board.hasSprints) {
        const later = laterByProject.get(project.id) ?? new Set<string>();
        periods = sprints.map((sprint) => ({
          id: String(sprint.id),
          name: sprint.name,
          startDate: sprint.startDate,
          endDate: sprint.closedAt,
        }));
        counts = sprints.map((sprint, index) => {
          const after = new Set([
            ...later,
            ...sprints
              .slice(index + 1)
              .flatMap((next) => next.issues.map((issue) => issue.key)),
          ]);
          const row = names.map(() => empty(false));
          for (const issue of parents(sprint.issues)) {
            const finished = finishedIn(
              issue,
              sprint.closedAt,
              after.has(issue.key)
            );
            for (const at of rowsOf(issue)) add(row[at]!, issue, finished);
          }
          return row;
        });
      } else {
        // Whole weeks counted back from now, the oldest first.
        const starts = Array.from(
          { length: RESOLVED_WEEKS },
          (_, index) => now - (RESOLVED_WEEKS - index) * WEEK_MS
        );
        periods = starts.map((start) => ({
          id: `week:${new Date(start).toISOString().slice(0, 10)}`,
          name: "",
          startDate: new Date(start).toISOString(),
          endDate: new Date(start + WEEK_MS).toISOString(),
        }));
        counts = starts.map((start) => {
          const row = names.map(() => empty(true));
          for (const issue of parents(board.resolved)) {
            const at = issue.resolvedAt ? Date.parse(issue.resolvedAt) : NaN;
            if (!(at >= start && at < start + WEEK_MS)) continue;
            for (const index of rowsOf(issue)) add(row[index]!, issue, true);
          }
          return row;
        });
      }

      const rows = names
        .map((name, index) => ({
          teamId:
            index > 0 && index <= project.teams.length
              ? project.teams[index - 1]!.id
              : null,
          name,
          whole: index === 0,
          outcomes: counts.map((row) => row[index]!),
        }))
        // The people in no Team are a row only when they did something.
        .filter(
          (row, index) =>
            index <= project.teams.length ||
            row.outcomes.some(
              (outcome) => outcome.finished + (outcome.carriedOver ?? 0) > 0
            )
        );

      return {
        projectId: project.id,
        projectName: project.name,
        boardId: board.boardId,
        boardName: board.boardName,
        by: board.hasSprints ? "sprints" : "weeks",
        periods,
        rows,
      };
    });
  });

  return {
    people: [...people.values()]
      .map(personOf)
      .sort(
        (a, b) =>
          openOf(b) - openOf(a) ||
          b.issues.length - a.issues.length ||
          a.displayName.localeCompare(b.displayName)
      ),
    unassigned: currentIssues.filter(
      (issue) => !issue.assignee && issue.statusCategory !== "done"
    ),
    outcomes,
    projects: workspace.projects
      .filter(
        (project) => project.jiraSources.length > 0 || project.teams.length > 0
      )
      .map((project) => ({
        projectId: project.id,
        projectName: project.name,
        teams: project.teams.map((team) => ({
          teamId: team.id,
          teamName: team.name,
        })),
      })),
  };
}
