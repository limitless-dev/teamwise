import { Injectable } from "@nestjs/common";

import type {
  AttentionItem,
  AttentionView,
  EnvironmentsView,
  MergeRequest,
  MergeRequestsView,
  ProjectSprints,
  QualityView,
  ReleasesView,
  Settings,
  SprintIssue,
  SprintsView,
  Tally,
  TeamWorkload,
  TimelineEvent,
  TimelineView,
  Workload,
} from "@teamwise/contracts";

import { RefreshService } from "../../collect/refresh.service";
import { SnapshotStore } from "../../collect/snapshot.store";
import {
  attentionSnapshotSchema,
  coverageSnapshotSchema,
  gapsSnapshotSchema,
  mergeRequestsSnapshotSchema,
  pipelinesSnapshotSchema,
  releasesSnapshotSchema,
  sprintsSnapshotSchema,
  vulnerabilitiesSnapshotSchema,
} from "../../collect/snapshots";
import { tally } from "../../collect/sprints.collector";
import {
  loadWorkspace,
  type Workspace,
  type WorkspaceProject,
} from "../../collect/workspace";
import { PrismaService } from "../../shared/prisma/prisma.service";
import { SettingsService } from "../settings/settings.service";
import { currentIssues, daysSince, enrichSources } from "./sprint-enrichment";

const DAY_MS = 86_400_000;
const plural = (count: number, one: string, many = `${one}s`) =>
  `${count} ${count === 1 ? one : many}`;

/** How far the timeline reaches back and ahead. */
const TIMELINE_PAST_DAYS = 60;
const TIMELINE_AHEAD_DAYS = 120;
/** How far back single changes (an issue moved, a merge) are listed. */
const RECENT_CHANGE_DAYS = 14;

/**
 * Builds what each screen shows from the collected data, the Projects set
 * up in Settings and the current thresholds. Nothing here calls Jira or
 * GitLab, so every screen answers at once.
 */
@Injectable()
export class DashboardsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly snapshots: SnapshotStore,
    private readonly settings: SettingsService,
    private readonly refresh: RefreshService
  ) {}

  // ── Merge Requests ────────────────────────────────────────────────────────

  private async loadMergeRequests(settings: Settings, workspace: Workspace) {
    const snapshot = await this.snapshots.read(
      "mergeRequests",
      mergeRequestsSnapshotSchema
    );
    // A Repository removed in Settings disappears at once, not at the next refresh.
    const repositoryIds = new Set(
      workspace.projects.flatMap((p) => p.repositories.map((r) => r.id))
    );
    const staleBefore =
      Date.now() - settings.thresholds.staleMergeRequestDays * DAY_MS;
    const current = (list: MergeRequest[]) =>
      list.filter((mr) => repositoryIds.has(mr.repositoryId));
    return {
      open: current(snapshot?.open ?? []).map((mr) => ({
        ...mr,
        stale: Date.parse(mr.updatedAt) < staleBefore,
      })),
      merged: current(snapshot?.merged ?? []),
      issues: snapshot?.issues ?? {},
    };
  }

  async mergeRequests(): Promise<MergeRequestsView> {
    const [settings, workspace] = await Promise.all([
      this.settings.get(),
      loadWorkspace(this.prisma),
    ]);
    return {
      ...(await this.loadMergeRequests(settings, workspace)),
      staleAfterDays: settings.thresholds.staleMergeRequestDays,
      freshness: await this.refresh.freshness(["mergeRequests"]),
    };
  }

  // ── Environments ──────────────────────────────────────────────────────────

  async environments(): Promise<EnvironmentsView> {
    const [workspace, gaps, pipelines] = await Promise.all([
      loadWorkspace(this.prisma),
      this.snapshots.read("gaps", gapsSnapshotSchema),
      this.snapshots.read("pipelines", pipelinesSnapshotSchema),
    ]);
    return {
      projects: workspace.projects
        .filter((project) => project.repositories.length > 0)
        .map((project) => ({
          projectId: project.id,
          projectName: project.name,
          repositories: project.repositories.map((repository) => {
            const collected = gaps?.repositories[repository.id];
            const pathIds = new Set(
              repository.promotionPaths.map((path) => path.id)
            );
            return {
              repositoryId: repository.id,
              name: repository.name,
              gitlabPath: repository.gitlabPath,
              webUrl: repository.webUrl,
              environments: repository.environments.map((environment) => ({
                environmentId: environment.id,
                name: environment.name,
                branch: environment.branch,
                isProduction: environment.isProduction,
                branchExists:
                  collected?.heads[environment.id]?.branchExists ?? true,
                head: collected?.heads[environment.id]?.head ?? null,
                pipeline: pipelines?.byEnvironment[environment.id] ?? null,
              })),
              gaps: (collected?.gaps ?? []).filter((gap) =>
                pathIds.has(gap.promotionPathId)
              ),
            };
          }),
        })),
      issues: gaps?.issues ?? {},
      freshness: await this.refresh.freshness(["gaps", "pipelines"]),
    };
  }

  // ── Sprints and workload ──────────────────────────────────────────────────

  private async loadSprints(settings: Settings, workspace: Workspace) {
    const snapshot = await this.snapshots.read(
      "sprints",
      sprintsSnapshotSchema
    );
    return new Map(
      workspace.projects.map((project) => {
        const sourceIds = new Set(project.jiraSources.map((s) => s.id));
        const collected =
          snapshot?.projects.find((p) => p.projectId === project.id)?.sources ??
          [];
        // A board reached through two Jira Sources (a project key and its
        // own board ID) is shown once, under the first.
        const boardsSeen = new Set<number>();
        const sources = collected
          .filter((source) => sourceIds.has(source.jiraSourceId))
          .map((source) => ({
            ...source,
            boards: source.boards.filter((board) => {
              if (boardsSeen.has(board.boardId)) return false;
              boardsSeen.add(board.boardId);
              return true;
            }),
          }));
        return [
          project.id,
          enrichSources(sources, workspace.members, settings.thresholds),
        ];
      })
    );
  }

  async sprints(): Promise<SprintsView> {
    const [settings, workspace] = await Promise.all([
      this.settings.get(),
      loadWorkspace(this.prisma),
    ]);
    const [sprints, mergeRequests] = await Promise.all([
      this.loadSprints(settings, workspace),
      this.loadMergeRequests(settings, workspace),
    ]);

    const projects: ProjectSprints[] = workspace.projects
      .filter(
        (project) => project.jiraSources.length > 0 || project.teams.length > 0
      )
      .map((project) => {
        const sources = sprints.get(project.id) ?? [];
        const issues = currentIssues(sources);
        return {
          projectId: project.id,
          projectName: project.name,
          sources,
          teams: teamWorkloads(
            project,
            workspace,
            issues,
            mergeRequests.open.filter((mr) => mr.projectId === project.id)
          ),
          unassigned: issues.filter(
            (issue) => !issue.assignee && issue.statusCategory !== "done"
          ).length,
        };
      });

    return {
      projects,
      stalledAfterDays: settings.thresholds.stalledIssueDays,
      freshness: await this.refresh.freshness(["sprints", "mergeRequests"]),
    };
  }

  // ── Releases and timeline ─────────────────────────────────────────────────

  async releases(): Promise<ReleasesView> {
    const [workspace, snapshot] = await Promise.all([
      loadWorkspace(this.prisma),
      this.snapshots.read("releases", releasesSnapshotSchema),
    ]);
    return {
      projects: workspace.projects
        .filter(
          (project) =>
            project.repositories.length > 0 ||
            (snapshot?.versions[project.id]?.length ?? 0) > 0
        )
        .map((project) => ({
          projectId: project.id,
          projectName: project.name,
          repositories: project.repositories.map(
            (repository) =>
              snapshot?.repositories[repository.id] ?? {
                repositoryId: repository.id,
                name: repository.name,
                gitlabPath: repository.gitlabPath,
                productionBranch:
                  repository.environments.find((env) => env.isProduction)
                    ?.branch ?? null,
                releases: [],
                unreleased: null,
                problem: null,
              }
          ),
          versions: snapshot?.versions[project.id] ?? [],
        })),
      issues: snapshot?.issues ?? {},
      freshness: await this.refresh.freshness(["releases"]),
    };
  }

  async timeline(): Promise<TimelineView> {
    const [settings, workspace] = await Promise.all([
      this.settings.get(),
      loadWorkspace(this.prisma),
    ]);
    const [releases, mergeRequests, sprints] = await Promise.all([
      this.snapshots.read("releases", releasesSnapshotSchema),
      this.loadMergeRequests(settings, workspace),
      this.loadSprints(settings, workspace),
    ]);
    const events: TimelineEvent[] = [];
    const todayKey = new Date().toISOString().slice(0, 10);
    const changedSince = Date.now() - RECENT_CHANGE_DAYS * DAY_MS;

    for (const project of workspace.projects) {
      for (const repository of project.repositories) {
        for (const release of releases?.repositories[repository.id]?.releases ??
          []) {
          if (!release.at) continue;
          events.push({
            key: `release:${repository.id}:${release.tag}`,
            kind: "release",
            at: release.at,
            title: `${repository.name} ${release.tag} released`,
            detail:
              release.commitCount === null
                ? null
                : `${plural(release.commitCount, "commit")}${release.issueKeys.length > 0 ? `, ${release.issueKeys.join(", ")}` : ""}`,
            projectName: project.name,
            url: release.url,
            overdue: false,
          });
        }
      }

      for (const version of releases?.versions[project.id] ?? []) {
        if (!version.releaseDate) continue;
        events.push({
          key: `version:${project.id}:${version.projectKey}:${version.name}`,
          kind: "version_due",
          at: version.releaseDate,
          title: `Jira version ${version.name} (${version.projectKey})`,
          detail: version.released
            ? "Marked released in Jira"
            : "Planned release date in Jira",
          projectName: project.name,
          url: null,
          overdue: !version.released && version.releaseDate < todayKey,
        });
      }

      for (const source of sprints.get(project.id) ?? []) {
        for (const board of source.boards) {
          for (const sprint of [
            ...board.activeSprints,
            ...board.upcomingSprints,
          ]) {
            if (sprint.startDate) {
              events.push({
                key: `sprint-start:${sprint.id}`,
                kind: "sprint_start",
                at: sprint.startDate,
                title: `${sprint.name} starts`,
                detail: board.boardName,
                projectName: project.name,
                url: null,
                overdue: false,
              });
            }
            if (sprint.endDate) {
              events.push({
                key: `sprint-end:${sprint.id}`,
                kind: "sprint_end",
                at: sprint.endDate,
                title: `${sprint.name} ends`,
                detail: board.boardName,
                projectName: project.name,
                url: null,
                overdue: false,
              });
            }
          }
        }
        for (const issue of currentIssues([source])) {
          const change = issue.lastStatusChange;
          if (
            change &&
            issue.statusChangedAt &&
            Date.parse(issue.statusChangedAt) >= changedSince
          ) {
            events.push({
              key: `issue-moved:${issue.key}:${issue.statusChangedAt}`,
              kind: "issue_moved",
              at: issue.statusChangedAt,
              title: `${issue.key} moved to ${change.to}: ${issue.summary}`,
              detail:
                [
                  change.from ? `From ${change.from}` : null,
                  change.by ? `by ${change.by}` : null,
                ]
                  .filter(Boolean)
                  .join(" ") || null,
              projectName: project.name,
              url: issue.url,
              overdue: false,
            });
          }
          if (!issue.dueDate || issue.statusCategory === "done") continue;
          events.push({
            key: `issue-due:${issue.key}`,
            kind: "issue_due",
            at: issue.dueDate,
            title: `${issue.key} is due: ${issue.summary}`,
            detail: `${issue.status}${issue.assignee ? ` · ${issue.assignee.displayName}` : " · unassigned"}`,
            projectName: project.name,
            url: issue.url,
            overdue: issue.dueDate < todayKey,
          });
        }
      }
    }

    for (const mr of mergeRequests.merged) {
      if (!mr.mergedAt) continue;
      if (!mr.isPromotion) {
        if (Date.parse(mr.mergedAt) < changedSince) continue;
        events.push({
          key: `merged:${mr.id}`,
          kind: "merged",
          at: mr.mergedAt,
          title: `${mr.repositoryName}: merged "${mr.title}"`,
          detail: `Into ${mr.targetBranch}${mr.author ? `, by ${mr.author.name}` : ""}`,
          projectName: mr.projectName,
          url: mr.url,
          overdue: false,
        });
        continue;
      }
      events.push({
        key: `promotion:${mr.id}`,
        kind: "promotion",
        at: mr.mergedAt,
        title: `${mr.repositoryName}: ${mr.sourceBranch} promoted to ${mr.targetBranch}`,
        detail: mr.author ? `Merge Request by ${mr.author.name}` : null,
        projectName: mr.projectName,
        url: mr.url,
        overdue: false,
      });
    }

    const from = Date.now() - TIMELINE_PAST_DAYS * DAY_MS;
    const to = Date.now() + TIMELINE_AHEAD_DAYS * DAY_MS;
    const seen = new Set<string>();
    return {
      events: events
        .filter((event) => {
          const time = Date.parse(event.at);
          if (seen.has(event.key) || time < from || time > to) return false;
          seen.add(event.key);
          return true;
        })
        .sort((a, b) => Date.parse(a.at) - Date.parse(b.at)),
      freshness: await this.refresh.freshness([
        "releases",
        "mergeRequests",
        "sprints",
      ]),
    };
  }

  // ── Coverage and vulnerabilities ──────────────────────────────────────────

  async quality(): Promise<QualityView> {
    const [workspace, coverage, vulnerabilities] = await Promise.all([
      loadWorkspace(this.prisma),
      this.snapshots.read("coverage", coverageSnapshotSchema),
      this.snapshots.read("vulnerabilities", vulnerabilitiesSnapshotSchema),
    ]);
    return {
      projects: workspace.projects
        .filter((project) => project.repositories.length > 0)
        .map((project) => ({
          projectId: project.id,
          projectName: project.name,
          repositories: project.repositories.map((repository) => ({
            repositoryId: repository.id,
            name: repository.name,
            gitlabPath: repository.gitlabPath,
            webUrl: repository.webUrl,
            coverage: coverage?.repositories[repository.id] ?? null,
            vulnerabilities:
              vulnerabilities?.repositories[repository.id] ?? null,
          })),
        })),
      freshness: await this.refresh.freshness(["coverage", "vulnerabilities"]),
    };
  }

  // ── Needs my attention ────────────────────────────────────────────────────

  async attention(): Promise<AttentionView> {
    const [settings, workspace] = await Promise.all([
      this.settings.get(),
      loadWorkspace(this.prisma),
    ]);
    const [personal, pipelines, mergeRequests, sprints, vulnerabilities, gone] =
      await Promise.all([
        this.snapshots.read("attention", attentionSnapshotSchema),
        this.snapshots.read("pipelines", pipelinesSnapshotSchema),
        this.loadMergeRequests(settings, workspace),
        this.loadSprints(settings, workspace),
        this.snapshots.read("vulnerabilities", vulnerabilitiesSnapshotSchema),
        this.prisma.attentionDismissal.findMany({ select: { itemKey: true } }),
      ]);

    const items: AttentionItem[] = [...(personal?.items ?? [])];
    const team = (
      item: Omit<AttentionItem, "scope" | "dismissed">
    ): AttentionItem => ({ ...item, scope: "team", dismissed: false });
    // A Merge Request already listed for the lead personally is not repeated.
    const personalMergeRequests = new Set(
      items
        .filter((item) => item.target?.type === "merge_request")
        .map((item) => item.reference)
    );

    for (const project of workspace.projects) {
      for (const repository of project.repositories) {
        for (const environment of repository.environments) {
          const pipeline = pipelines?.byEnvironment[environment.id];
          if (pipeline?.status !== "failed") continue;
          items.push(
            team({
              key: `pipeline-failed:${environment.id}:${pipeline.id}`,
              kind: "pipeline_failed",
              system: "gitlab",
              title: `Pipeline failed on ${environment.name} of ${repository.name}`,
              detail: `The latest pipeline on the ${environment.branch} branch did not pass.`,
              reference: repository.gitlabPath,
              url: pipeline.url,
              projectName: project.name,
              actor: null,
              occurredAt: pipeline.at,
              target: null,
            })
          );
        }

        const found = vulnerabilities?.repositories[repository.id];
        if (found && found.open.critical + found.open.high > 0) {
          const { critical, high } = found.open;
          items.push(
            team({
              key: `vulnerabilities:${repository.id}:${critical}:${high}`,
              kind: "vulnerability",
              system: "gitlab",
              title: `${[
                critical > 0 ? `${critical} critical` : null,
                high > 0 ? `${high} high` : null,
              ]
                .filter(Boolean)
                .join(
                  " and "
                )} severity ${critical + high === 1 ? "vulnerability" : "vulnerabilities"} open in ${repository.name}`,
              detail: `In ${plural(found.packages.filter((p) => p.open.critical + p.open.high > 0).length, "Package")}.`,
              reference: repository.gitlabPath,
              url: repository.webUrl
                ? `${repository.webUrl}/-/security/vulnerability_report`
                : null,
              projectName: project.name,
              actor: null,
              occurredAt: null,
              target: null,
            })
          );
        }
      }

      for (const issue of currentIssues(sprints.get(project.id) ?? [])) {
        if (issue.statusCategory === "done") continue;
        const base = {
          system: "jira" as const,
          title: issue.summary,
          reference: issue.key,
          url: issue.url,
          projectName: project.name,
          actor: issue.assignee?.displayName ?? null,
          target: { type: "jira_issue" as const, issueKey: issue.key },
        };
        const since = issue.statusChangedAt ?? issue.updatedAt;
        if (issue.blocked) {
          items.push(
            team({
              ...base,
              key: `blocked-issue:${issue.key}`,
              kind: "blocked_issue",
              detail: `${issue.status}${since ? ` for ${plural(daysSince(since), "day")}` : ""}${issue.assignee ? ` · ${issue.assignee.displayName}` : ""}`,
              occurredAt: since,
            })
          );
        } else if (issue.stalled) {
          items.push(
            team({
              ...base,
              key: `stalled-issue:${issue.key}`,
              kind: "stalled_issue",
              detail: `${issue.status} with no status change for ${plural(daysSince(since!), "day")}${issue.assignee ? ` · ${issue.assignee.displayName}` : ""}`,
              occurredAt: since,
            })
          );
        }
        if (!issue.assignee) {
          items.push(
            team({
              ...base,
              key: `unassigned-issue:${issue.key}`,
              kind: "unassigned_issue",
              detail: `${issue.status} with nobody assigned.`,
              occurredAt: issue.updatedAt,
            })
          );
        }
      }
    }

    for (const mr of mergeRequests.open) {
      if (!mr.stale || personalMergeRequests.has(mr.reference)) continue;
      items.push(
        team({
          key: `stale-merge-request:${mr.id}`,
          kind: "stale_merge_request",
          system: "gitlab",
          title: mr.title,
          detail: `No activity for ${plural(daysSince(mr.updatedAt), "day")}${mr.author ? ` · by ${mr.author.name}` : ""}${mr.draft ? " · draft" : ""}`,
          reference: mr.reference,
          url: mr.url,
          projectName: mr.projectName,
          actor: mr.author?.name ?? null,
          occurredAt: mr.updatedAt,
          target: {
            type: "merge_request",
            gitlabProjectId: mr.gitlabProjectId,
            iid: mr.iid,
            reference: mr.reference,
          },
        })
      );
    }

    const dismissed = new Set(gone.map((row) => row.itemKey));
    const marked = items
      .map((item) => ({ ...item, dismissed: dismissed.has(item.key) }))
      .sort((a, b) => (b.occurredAt ?? "").localeCompare(a.occurredAt ?? ""));
    const live = marked.filter((item) => !item.dismissed);

    return {
      items: marked,
      counts: {
        personal: live.filter((item) => item.scope === "personal").length,
        team: live.filter((item) => item.scope === "team").length,
        dismissed: marked.length - live.length,
      },
      freshness: await this.refresh.freshness([
        "attention",
        "pipelines",
        "mergeRequests",
        "sprints",
        "vulnerabilities",
      ]),
    };
  }

  async dismiss(key: string) {
    await this.prisma.attentionDismissal.upsert({
      where: { itemKey: key },
      create: { itemKey: key },
      update: {},
    });
  }

  async restore(key: string) {
    await this.prisma.attentionDismissal.deleteMany({
      where: { itemKey: key },
    });
  }
}

/** What each person in a Project is carrying, grouped by Team. */
function teamWorkloads(
  project: WorkspaceProject,
  workspace: Workspace,
  issues: SprintIssue[],
  openMergeRequests: MergeRequest[]
): TeamWorkload[] {
  const memberById = new Map(workspace.members.map((m) => [m.id, m]));

  const workloadOf = (
    memberId: string | null,
    displayName: string,
    own: SprintIssue[],
    gitlabUsername: string | null
  ): Workload => {
    const open = own.filter((issue) => issue.statusCategory !== "done");
    const username = gitlabUsername?.toLowerCase();
    const pointTally: Tally | null = own.some((i) => i.points !== null)
      ? tally(own, (issue) => issue.points ?? 0)
      : null;
    return {
      memberId,
      displayName,
      issueTally: tally(own, () => 1),
      pointTally,
      openIssueKeys: open.map((issue) => issue.key),
      stalledIssues: open.filter((issue) => issue.stalled).length,
      blockedIssues: open.filter((issue) => issue.blocked).length,
      openMergeRequests: username
        ? openMergeRequests.filter(
            (mr) => mr.author?.username.toLowerCase() === username
          ).length
        : 0,
      reviewsWaiting: username
        ? openMergeRequests.filter(
            (mr) =>
              !mr.draft &&
              mr.reviewers.some((r) => r.username.toLowerCase() === username)
          ).length
        : 0,
    };
  };

  const forMember = (memberId: string): Workload | null => {
    const member = memberById.get(memberId);
    if (!member) return null;
    return workloadOf(
      member.id,
      member.displayName,
      issues.filter((issue) => issue.memberId === member.id),
      member.gitlabUsername
    );
  };

  const teams: TeamWorkload[] = project.teams.map((team) => ({
    teamId: team.id,
    teamName: team.name,
    members: team.memberIds
      .map(forMember)
      .filter((workload) => workload !== null)
      .sort((a, b) => a.displayName.localeCompare(b.displayName)),
  }));

  // People with work in this Project who are in none of its Teams.
  const inATeam = new Set(project.teams.flatMap((team) => team.memberIds));
  const others = new Map<string, Workload>();
  for (const issue of issues) {
    if (!issue.assignee) continue;
    if (issue.memberId && inATeam.has(issue.memberId)) continue;
    const id = issue.memberId ?? `name:${issue.assignee.displayName}`;
    if (others.has(id)) continue;
    const member = issue.memberId ? memberById.get(issue.memberId) : null;
    others.set(
      id,
      workloadOf(
        member?.id ?? null,
        member?.displayName ?? issue.assignee.displayName,
        issues.filter((candidate) =>
          issue.memberId
            ? candidate.memberId === issue.memberId
            : !candidate.memberId &&
              candidate.assignee?.displayName === issue.assignee!.displayName
        ),
        member?.gitlabUsername ?? null
      )
    );
  }
  if (others.size > 0) {
    teams.push({
      teamId: null,
      teamName: project.teams.length > 0 ? "Not in a Team" : "People",
      members: [...others.values()].sort((a, b) =>
        a.displayName.localeCompare(b.displayName)
      ),
    });
  }
  return teams;
}
