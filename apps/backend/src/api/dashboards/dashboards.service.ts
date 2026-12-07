import { Injectable } from "@nestjs/common";

import type {
  AttentionItem,
  AttentionView,
  EnvironmentsView,
  MergeRequest,
  MergeRequestsView,
  ProjectSprints,
  ReleasesView,
  Settings,
  SprintIssue,
  SprintsView,
  Tally,
  TeamWorkload,
  TestsView,
  TimelineEvent,
  TimelineView,
  VulnerabilitiesView,
  Workload,
  WorkloadView,
} from "@teamwise/contracts";

import { RefreshService } from "../../collect/refresh.service";
import { SnapshotStore } from "../../collect/snapshot.store";
import {
  attentionSnapshotSchema,
  gapsSnapshotSchema,
  mergeRequestsSnapshotSchema,
  pipelinesSnapshotSchema,
  releasesSnapshotSchema,
  sprintsSnapshotSchema,
  testsSnapshotSchema,
  vulnerabilitiesSnapshotSchema,
} from "../../collect/snapshots";
import { tally } from "../../collect/sprints.collector";
import {
  allRepositories,
  excludedFrom,
  loadWorkspace,
  naming,
  projectsRead,
  reads,
  repositoriesRead,
  type Workspace,
  type WorkspaceProject,
} from "../../collect/workspace";
import { PrismaService } from "../../shared/prisma/prisma.service";
import { NO_AREA } from "../insights/areas";
import { InsightsService } from "../insights/insights.service";
import { withoutPlaceholders } from "../settings/placeholders";
import { SettingsService } from "../settings/settings.service";
import {
  attentionPriority,
  attentionSubject,
  byUrgency,
  type PriorityFacts,
} from "./attention-priority";
import {
  assigneeOf,
  currentIssues,
  daysSince,
  enrichSources,
  qaOf,
  sameHolder,
  withoutRepeats,
  type Holder,
} from "./sprint-enrichment";
import { buildWorkload, pastWithoutRepeats } from "./workload";

const DAY_MS = 86_400_000;
const plural = (count: number, one: string, many = `${one}s`) =>
  `${count} ${count === 1 ? one : many}`;

/** How far the timeline reaches back and ahead. */
const TIMELINE_PAST_DAYS = 60;
const TIMELINE_AHEAD_DAYS = 120;
/** How far back single changes (an issue moved, a merge) are listed. */
const RECENT_CHANGE_DAYS = 14;
/** The parts of a timeline event that only some kinds of event have. */
const NO_PARTS = {
  repositoryId: null,
  summary: null,
  from: null,
  to: null,
  statusCategory: null,
  person: null,
  note: null,
} satisfies Partial<TimelineEvent>;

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
    private readonly refresh: RefreshService,
    private readonly insights: InsightsService
  ) {}

  // ── Merge Requests ────────────────────────────────────────────────────────

  private async loadMergeRequests(settings: Settings, workspace: Workspace) {
    const snapshot = await this.snapshots.read(
      "mergeRequests",
      mergeRequestsSnapshotSchema
    );
    // A Repository removed in Settings, or Excluded from Merge Requests,
    // disappears at once, and a new Title shows at once: neither waits for
    // the next refresh.
    const called = new Map(
      repositoriesRead(workspace, "mergeRequests").map(({ repository }) => [
        repository.id,
        repository.label,
      ])
    );
    const staleBefore =
      Date.now() - settings.thresholds.staleMergeRequestDays * DAY_MS;
    const current = (list: MergeRequest[]) =>
      list.flatMap((mr) => {
        const repositoryName = called.get(mr.repositoryId);
        return repositoryName === undefined ? [] : [{ ...mr, repositoryName }];
      });
    return {
      open: current(snapshot?.open ?? []).map((mr) => ({
        ...mr,
        stale: Date.parse(mr.updatedAt) < staleBefore,
      })),
      merged: current(snapshot?.merged ?? []),
      issues: withoutPlaceholders(
        snapshot?.issues ?? {},
        settings.placeholders
      ),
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
      excluded: excludedFrom(workspace, "mergeRequests"),
      freshness: await this.refresh.freshness(["mergeRequests"]),
    };
  }

  // ── Environments ──────────────────────────────────────────────────────────

  async environments(): Promise<EnvironmentsView> {
    const [settings, workspace, gaps, pipelines] = await Promise.all([
      this.settings.get(),
      loadWorkspace(this.prisma),
      this.snapshots.read("gaps", gapsSnapshotSchema),
      this.snapshots.read("pipelines", pipelinesSnapshotSchema),
    ]);
    return {
      projects: projectsRead(workspace, "environments")
        .filter((project) => project.repositories.length > 0)
        .map((project) => ({
          projectId: project.id,
          projectName: project.name,
          repositories: project.repositories.map((repository) => {
            const collected = gaps?.repositories[repository.id];
            const pathIds = new Set(
              repository.deploymentPaths.map((path) => path.id)
            );
            return {
              repositoryId: repository.id,
              ...naming(repository),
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
                pathIds.has(gap.deploymentPathId)
              ),
            };
          }),
        })),
      excluded: excludedFrom(workspace, "environments"),
      issues: withoutPlaceholders(gaps?.issues ?? {}, settings.placeholders),
      freshness: await this.refresh.freshness(["gaps", "pipelines"]),
    };
  }

  // ── Sprints ───────────────────────────────────────────────────────────────

  private async loadSprints(settings: Settings, workspace: Workspace) {
    return (await this.loadSprintWork(settings, workspace)).byProject;
  }

  private async loadSprintWork(settings: Settings, workspace: Workspace) {
    const snapshot = await this.snapshots.read(
      "sprints",
      sprintsSnapshotSchema
    );
    const byProject = new Map(
      workspace.projects.map((project) => {
        const sourceIds = new Set(project.jiraSources.map((s) => s.id));
        const collected =
          snapshot?.projects.find((p) => p.projectId === project.id)?.sources ??
          [];
        const sources = withoutRepeats(
          collected.filter((source) => sourceIds.has(source.jiraSourceId))
        );
        return [
          project.id,
          enrichSources(sources, workspace.members, settings),
        ];
      })
    );
    // The past of the same Jira Sources (ADR 0004), each board and each
    // closed sprint once.
    const pastByProject = new Map(
      workspace.projects.map((project) => {
        const sourceIds = new Set(project.jiraSources.map((s) => s.id));
        const collected =
          snapshot?.projects.find((p) => p.projectId === project.id)?.history ??
          [];
        return [
          project.id,
          pastWithoutRepeats(
            collected.filter((board) => sourceIds.has(board.jiraSourceId))
          ),
        ];
      })
    );
    return { byProject, pastByProject, qaField: snapshot?.qaField ?? null };
  }

  // ── Workload ──────────────────────────────────────────────────────────────

  async workload(): Promise<WorkloadView> {
    const [settings, workspace] = await Promise.all([
      this.settings.get(),
      loadWorkspace(this.prisma),
    ]);
    const [{ byProject, pastByProject, qaField }, mergeRequests] =
      await Promise.all([
        this.loadSprintWork(settings, workspace),
        this.loadMergeRequests(settings, workspace),
      ]);
    const { thresholds } = settings;
    return {
      ...buildWorkload({
        workspace,
        work: workspace.projects.map((project) => ({
          project,
          sources: byProject.get(project.id) ?? [],
          past: pastByProject.get(project.id) ?? [],
        })),
        openMergeRequests: mergeRequests.open,
        thresholds,
        placeholders: settings.placeholders,
      }),
      usualSprints: thresholds.usualSprints,
      aboveUsualPercent: thresholds.aboveUsualPercent,
      stalledAfterDays: thresholds.stalledIssueDays,
      qaField,
      freshness: await this.refresh.freshness(["sprints", "mergeRequests"]),
    };
  }

  async sprints(): Promise<SprintsView> {
    const [settings, workspace] = await Promise.all([
      this.settings.get(),
      loadWorkspace(this.prisma),
    ]);
    const [{ byProject: sprints, qaField }, mergeRequests] = await Promise.all([
      this.loadSprintWork(settings, workspace),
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
      qaField,
      freshness: await this.refresh.freshness(["sprints", "mergeRequests"]),
    };
  }

  // ── Releases and timeline ─────────────────────────────────────────────────

  async releases(): Promise<ReleasesView> {
    const [settings, workspace, snapshot] = await Promise.all([
      this.settings.get(),
      loadWorkspace(this.prisma),
      this.snapshots.read("releases", releasesSnapshotSchema),
    ]);
    return {
      projects: projectsRead(workspace, "releases")
        .filter(
          (project) =>
            project.repositories.length > 0 ||
            (snapshot?.versions[project.id]?.length ?? 0) > 0
        )
        .map((project) => ({
          projectId: project.id,
          projectName: project.name,
          repositories: project.repositories.map((repository) => ({
            ...(snapshot?.repositories[repository.id] ?? {
              repositoryId: repository.id,
              gitlabPath: repository.gitlabPath,
              productionBranch:
                repository.environments.find((env) => env.isProduction)
                  ?.branch ?? null,
              releases: [],
              olderNotRead: false,
              unreleased: null,
              problem: null,
            }),
            // As it is called now, whatever it was called when collected.
            ...naming(repository),
          })),
          versions: snapshot?.versions[project.id] ?? [],
        })),
      excluded: excludedFrom(workspace, "releases"),
      issues: withoutPlaceholders(
        snapshot?.issues ?? {},
        settings.placeholders
      ),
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
        if (!reads(repository, "releases")) continue;
        for (const release of releases?.repositories[repository.id]?.releases ??
          []) {
          if (!release.at) continue;
          const contents =
            release.commitCount === null
              ? null
              : `${plural(release.commitCount, "commit")}${release.issueKeys.length > 0 ? `, ${release.issueKeys.join(", ")}` : ""}`;
          events.push({
            ...NO_PARTS,
            key: `release:${repository.id}:${release.tag}`,
            kind: "release",
            at: release.at,
            title: `${repository.label} ${release.tag} released`,
            detail: contents,
            subject: `${repository.label} ${release.tag}`,
            note: contents,
            projectName: project.name,
            repositoryId: repository.id,
            url: release.url,
            overdue: false,
          });
        }
      }

      for (const version of releases?.versions[project.id] ?? []) {
        if (!version.releaseDate) continue;
        events.push({
          ...NO_PARTS,
          key: `version:${project.id}:${version.projectKey}:${version.name}`,
          kind: "version_due",
          at: version.releaseDate,
          title: `Jira version ${version.name} (${version.projectKey})`,
          detail: version.released
            ? "Marked released in Jira"
            : "Planned release date in Jira",
          subject: `${version.projectKey} ${version.name}`,
          note: version.released ? "Marked released" : "Not released yet",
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
                ...NO_PARTS,
                key: `sprint-start:${sprint.id}`,
                kind: "sprint_start",
                at: sprint.startDate,
                title: `${sprint.name} starts`,
                detail: board.boardName,
                subject: sprint.name,
                note: board.boardName,
                projectName: project.name,
                url: null,
                overdue: false,
              });
            }
            if (sprint.endDate) {
              events.push({
                ...NO_PARTS,
                key: `sprint-end:${sprint.id}`,
                kind: "sprint_end",
                at: sprint.endDate,
                title: `${sprint.name} ends`,
                detail: board.boardName,
                subject: sprint.name,
                note: board.boardName,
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
              ...NO_PARTS,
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
              subject: issue.key,
              summary: issue.summary,
              from: change.from,
              to: change.to,
              statusCategory: issue.statusCategory,
              person: change.by,
              projectName: project.name,
              url: issue.url,
              overdue: false,
            });
          }
          if (!issue.dueDate || issue.statusCategory === "done") continue;
          events.push({
            ...NO_PARTS,
            key: `issue-due:${issue.key}`,
            kind: "issue_due",
            at: issue.dueDate,
            title: `${issue.key} is due: ${issue.summary}`,
            detail: `${issue.status}${issue.assignee ? ` · ${issue.assignee.displayName}` : " · unassigned"}`,
            subject: issue.key,
            summary: issue.summary,
            to: issue.status,
            statusCategory: issue.statusCategory,
            person: issue.assignee?.displayName ?? null,
            projectName: project.name,
            url: issue.url,
            overdue: issue.dueDate < todayKey,
          });
        }
      }
    }

    for (const mr of mergeRequests.merged) {
      if (!mr.mergedAt) continue;
      if (!mr.environmentMerge) {
        if (Date.parse(mr.mergedAt) < changedSince) continue;
        events.push({
          ...NO_PARTS,
          key: `merged:${mr.id}`,
          kind: "merged",
          at: mr.mergedAt,
          title: `${mr.repositoryName}: merged "${mr.title}"`,
          detail: `Into ${mr.targetBranch}${mr.author ? `, by ${mr.author.name}` : ""}`,
          subject: mr.repositoryName,
          summary: mr.title,
          to: mr.targetBranch,
          person: mr.author?.name ?? null,
          projectName: mr.projectName,
          repositoryId: mr.repositoryId,
          url: mr.url,
          overdue: false,
        });
        continue;
      }
      // The merge is what teamwise knows; the title claims nothing about
      // what runs on the target afterwards.
      const down = mr.environmentMerge === "merge_down";
      events.push({
        ...NO_PARTS,
        key: `${mr.environmentMerge}:${mr.id}`,
        kind: mr.environmentMerge,
        at: mr.mergedAt,
        title: `${mr.repositoryName}: ${down ? "Merge down" : "Deployment"} from ${mr.sourceBranch} to ${mr.targetBranch}`,
        detail: mr.author ? `Merge Request by ${mr.author.name}` : null,
        subject: mr.repositoryName,
        from: mr.sourceBranch,
        to: mr.targetBranch,
        person: mr.author?.name ?? null,
        projectName: mr.projectName,
        repositoryId: mr.repositoryId,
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

  async tests(): Promise<TestsView> {
    const [workspace, collected] = await Promise.all([
      loadWorkspace(this.prisma),
      this.snapshots.read("coverage", testsSnapshotSchema),
    ]);
    return {
      projects: projectsRead(workspace, "tests")
        .filter((project) => project.repositories.length > 0)
        .map((project) => ({
          projectId: project.id,
          projectName: project.name,
          repositories: project.repositories.map((repository) => ({
            repositoryId: repository.id,
            ...naming(repository),
            gitlabPath: repository.gitlabPath,
            webUrl: repository.webUrl,
            coverage: collected?.repositories[repository.id]?.coverage ?? null,
            tests: collected?.repositories[repository.id]?.tests ?? null,
          })),
        })),
      excluded: excludedFrom(workspace, "tests"),
      freshness: await this.refresh.freshness(["coverage"]),
    };
  }

  async vulnerabilities(): Promise<VulnerabilitiesView> {
    const [workspace, collected] = await Promise.all([
      loadWorkspace(this.prisma),
      this.snapshots.read("vulnerabilities", vulnerabilitiesSnapshotSchema),
    ]);
    return {
      projects: projectsRead(workspace, "vulnerabilities")
        .filter((project) => project.repositories.length > 0)
        .map((project) => ({
          projectId: project.id,
          projectName: project.name,
          repositories: project.repositories.map((repository) => ({
            repositoryId: repository.id,
            ...naming(repository),
            gitlabPath: repository.gitlabPath,
            webUrl: repository.webUrl,
            vulnerabilities: collected?.repositories[repository.id] ?? null,
          })),
        })),
      excluded: excludedFrom(workspace, "vulnerabilities"),
      freshness: await this.refresh.freshness(["vulnerabilities"]),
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

    const now = Date.now();
    const ranked = (
      item: Omit<AttentionItem, "priority" | "subject">,
      facts?: PriorityFacts
    ): AttentionItem => ({
      ...item,
      priority: attentionPriority(item.kind, facts, now),
      subject: attentionSubject(item),
    });
    // What is aimed at the lead is listed whatever the lead Excluded its
    // Repository from; the Repository is found only to filter by it.
    const byPath = new Map(
      allRepositories(workspace).map(({ repository }) => [
        repository.gitlabPath.toLowerCase(),
        repository.id,
      ])
    );
    const repositoryOf = (reference: string | null) =>
      (reference && byPath.get(reference.split(/[!#]/)[0]!.toLowerCase())) ||
      null;
    const items: AttentionItem[] = (personal?.items ?? []).map(
      ({ facts, ...item }) =>
        ranked(
          {
            ...item,
            repositoryId:
              item.system === "gitlab" ? repositoryOf(item.reference) : null,
          },
          facts
        )
    );
    const team = (
      item: Omit<AttentionItem, "scope" | "dismissed" | "priority" | "subject">,
      facts?: PriorityFacts
    ): AttentionItem =>
      ranked({ ...item, scope: "team", dismissed: false }, facts);
    // A Merge Request already listed for the lead personally is not repeated.
    const personalMergeRequests = new Set(
      items
        .filter((item) => item.target?.type === "merge_request")
        .map((item) => item.reference)
    );

    for (const project of workspace.projects) {
      for (const repository of project.repositories) {
        for (const environment of reads(repository, "environments")
          ? repository.environments
          : []) {
          const pipeline = pipelines?.byEnvironment[environment.id];
          if (pipeline?.status !== "failed") continue;
          items.push(
            team({
              key: `pipeline-failed:${environment.id}:${pipeline.id}`,
              kind: "pipeline_failed",
              system: "gitlab",
              title: `Pipeline failed on ${environment.name} of ${repository.label}`,
              detail: `The latest pipeline on the ${environment.branch} branch did not pass`,
              reference: repository.gitlabPath,
              url: pipeline.url,
              projectName: project.name,
              repositoryId: repository.id,
              actor: null,
              occurredAt: pipeline.at,
              target: null,
            })
          );
        }

        const found = reads(repository, "vulnerabilities")
          ? vulnerabilities?.repositories[repository.id]
          : undefined;
        if (found && found.open.critical + found.open.high > 0) {
          const { critical, high } = found.open;
          items.push(
            team(
              {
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
                  )} severity ${critical + high === 1 ? "vulnerability" : "vulnerabilities"} open in ${repository.label}`,
                detail: `In ${plural(found.packages.filter((p) => p.open.critical + p.open.high > 0).length, "Package")}`,
                reference: repository.gitlabPath,
                url: repository.webUrl
                  ? `${repository.webUrl}/-/security/vulnerability_report`
                  : null,
                projectName: project.name,
                repositoryId: repository.id,
                actor: null,
                occurredAt: null,
                target: null,
              },
              { critical }
            )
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
          repositoryId: null,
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
              detail: `${issue.status}${since ? ` for ${plural(daysSince(since), "day")}` : ""}`,
              occurredAt: since,
            })
          );
        } else if (issue.stalled) {
          items.push(
            team({
              ...base,
              key: `stalled-issue:${issue.key}`,
              kind: "stalled_issue",
              detail: `${issue.status} with no status change for ${plural(daysSince(since!), "day")}`,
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
              detail: `${issue.status} with nobody assigned`,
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
          detail: `No activity for ${plural(daysSince(mr.updatedAt), "day")}${mr.draft ? " · still a draft" : ""}`,
          reference: mr.reference,
          url: mr.url,
          projectName: mr.projectName,
          repositoryId: mr.repositoryId,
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

    // An Area nobody still here knows is the one Insight about the code
    // that cannot wait for the next time the lead sits down to plan.
    const knowledge = await this.insights.knowledge();
    for (const project of knowledge.projects) {
      for (const repository of project.repositories) {
        for (const area of repository.areas) {
          if (area.standing !== "orphaned" || area.name === NO_AREA) continue;
          items.push(
            team({
              key: `orphaned-area:${repository.repositoryId}:${area.name}`,
              kind: "orphaned_area",
              system: "gitlab",
              title: `Nobody still here knows ${area.name} in ${repository.name}`,
              detail: `${Math.round(area.gone * 100)}% of what was known of it was held by people who have left`,
              reference: null,
              url: null,
              projectName: project.projectName,
              repositoryId: repository.repositoryId,
              actor: null,
              occurredAt: null,
              target: null,
            })
          );
        }
      }
    }

    const dismissed = new Set(gone.map((row) => row.itemKey));
    const marked = items
      .map((item) => ({ ...item, dismissed: dismissed.has(item.key) }))
      .sort(byUrgency);
    const live = marked.filter((item) => !item.dismissed);

    return {
      items: marked,
      counts: {
        first: new Set(
          live
            .filter((item) => item.priority === "first")
            .map((item) => item.subject)
        ).size,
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

/** Someone an issue names, as its assignee or as its QA. */
/**
 * What each person in a Project is carrying, grouped by Team. Someone
 * carries the issues assigned to them; the ones they are the QA of are
 * counted beside those, not among them.
 */
function teamWorkloads(
  project: WorkspaceProject,
  workspace: Workspace,
  issues: SprintIssue[],
  openMergeRequests: MergeRequest[]
): TeamWorkload[] {
  const memberById = new Map(workspace.members.map((m) => [m.id, m]));

  const workloadOf = (who: Holder, gitlabUsername: string | null): Workload => {
    const own = issues.filter((issue) => sameHolder(assigneeOf(issue), who));
    const open = own.filter((issue) => issue.statusCategory !== "done");
    const username = gitlabUsername?.toLowerCase();
    const pointTally: Tally | null = own.some((i) => i.points !== null)
      ? tally(own, (issue) => issue.points ?? 0)
      : null;
    return {
      memberId: who.memberId,
      displayName: who.displayName,
      issueTally: tally(own, () => 1),
      pointTally,
      openIssueKeys: open.map((issue) => issue.key),
      qaIssueKeys: issues
        .filter(
          (issue) =>
            issue.statusCategory !== "done" && sameHolder(qaOf(issue), who)
        )
        .map((issue) => issue.key),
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
      { memberId: member.id, displayName: member.displayName },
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
    for (const holder of [assigneeOf(issue), qaOf(issue)]) {
      if (!holder) continue;
      if (holder.memberId && inATeam.has(holder.memberId)) continue;
      const id = holder.memberId ?? `name:${holder.displayName}`;
      if (others.has(id)) continue;
      const member = holder.memberId ? memberById.get(holder.memberId) : null;
      others.set(
        id,
        workloadOf(
          {
            memberId: member?.id ?? null,
            displayName: member?.displayName ?? holder.displayName,
          },
          member?.gitlabUsername ?? null
        )
      );
    }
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
