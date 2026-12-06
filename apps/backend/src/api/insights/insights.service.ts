import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";

import type {
  Area,
  AreaDebt,
  Author,
  AuthorSorting,
  AuthorStanding,
  AuthorsView,
  DebtView,
  Finding,
  KnowledgeView,
  RepositoryAreas,
  RepositoryDebt,
  RepositoryKnowledge,
  ReviewSuggestion,
  Settings,
} from "@teamwise/contracts";

import { JiraLinks } from "../../collect/jira-links";
import { RefreshService } from "../../collect/refresh.service";
import { SnapshotStore } from "../../collect/snapshot.store";
import {
  codeSnapshotSchema,
  type CodeFile,
  type CodeRepository,
  type CodeSnapshot,
} from "../../collect/snapshots";
import {
  excludedFrom,
  loadWorkspace,
  naming,
  projectsRead,
  repositoriesRead,
  type Workspace,
  type WorkspaceRepository,
} from "../../collect/workspace";
import { PrismaService } from "../../shared/prisma/prisma.service";
import { withoutPlaceholders } from "../settings/placeholders";
import { SettingsService } from "../settings/settings.service";
import { areaFinder, NO_AREA, proposeAreas } from "./areas";
import { suggestStanding } from "./authors";
import { areaKnowledge, suggestReviewer, type KnownPerson } from "./knowledge";

/** What an accepted Finding is compared with, to tell when it has got worse. */
type Baseline = { changes: number; fixes: number; markers: number };

const STANDING = {
  MEMBER: "member",
  LEFT: "left",
  IGNORED: "ignored",
} as const satisfies Record<string, AuthorStanding>;
const TO_ROW = { member: "MEMBER", left: "LEFT", ignored: "IGNORED" } as const;

const findingKey = (repositoryId: string, path: string) =>
  `file:${repositoryId}:${path}`;

/** How often a file changes, weighted by its size and the Fixes it needed. */
export function heatOf(file: {
  changes: number;
  lines: number;
  fixes: number;
}) {
  const heat =
    file.changes * (1 + file.fixes) * Math.log10(Math.max(file.lines, 10));
  return Math.round(heat * 10) / 10;
}

/**
 * An accepted Finding comes back when the file has needed another Fix, or
 * changes or holds notes half as often again as when it was accepted.
 */
export function hasWorsened(baseline: Baseline, now: Baseline): boolean {
  return (
    now.fixes > baseline.fixes ||
    now.changes >= Math.max(baseline.changes + 2, baseline.changes * 1.5) ||
    now.markers >= Math.max(baseline.markers + 2, baseline.markers * 1.5)
  );
}

const readBaseline = (value: unknown): Baseline | null => {
  if (typeof value !== "object" || value === null) return null;
  const { changes, fixes, markers } = value as Record<string, unknown>;
  return typeof changes === "number" &&
    typeof fixes === "number" &&
    typeof markers === "number"
    ? { changes, fixes, markers }
    : null;
};

/**
 * Builds the Insights from the history teamwise read out of its clones, the
 * lead's Areas and what the lead said of each Author and Finding. Like the
 * dashboards, nothing here calls Jira or GitLab (ADR 0002).
 */
@Injectable()
export class InsightsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly snapshots: SnapshotStore,
    private readonly settings: SettingsService,
    private readonly refresh: RefreshService,
    private readonly links: JiraLinks
  ) {}

  private code() {
    return this.snapshots.read("code", codeSnapshotSchema);
  }

  // ── Authors ───────────────────────────────────────────────────────────────

  private async loadAuthors(
    workspace: Workspace,
    code: CodeSnapshot | null
  ): Promise<Author[]> {
    const rows = await this.prisma.author.findMany();
    const sorted = new Map(rows.map((row) => [row.email, row]));
    const authors = new Map<string, Author>();
    // An Author seen only in a Repository Excluded from Insights is not
    // listed; what the lead said of them is kept for when it comes back.
    for (const { repository } of repositoriesRead(workspace, "insights")) {
      for (const seen of code?.repositories[repository.id]?.authors ?? []) {
        const known = authors.get(seen.email);
        if (known) {
          known.commits += seen.commits;
          if (!known.firstAt || seen.firstAt < known.firstAt) {
            known.firstAt = seen.firstAt;
          }
          if (!known.lastAt || seen.lastAt > known.lastAt) {
            known.lastAt = seen.lastAt;
            known.name = seen.name;
          }
          if (!known.repositories.includes(repository.label)) {
            known.repositories.push(repository.label);
          }
          continue;
        }
        const row = sorted.get(seen.email);
        // A Member removed since leaves the Author to be sorted again.
        const standing: AuthorStanding =
          row && !(row.standing === "MEMBER" && !row.memberId)
            ? STANDING[row.standing]
            : "unsorted";
        authors.set(seen.email, {
          email: seen.email,
          name: seen.name,
          standing,
          memberId: standing === "member" ? (row?.memberId ?? null) : null,
          commits: seen.commits,
          firstAt: seen.firstAt,
          lastAt: seen.lastAt,
          repositories: [repository.label],
          suggestion: null,
        });
      }
    }
    for (const author of authors.values()) {
      if (author.standing === "unsorted") {
        author.suggestion = suggestStanding(author, workspace.members);
      }
    }
    return [...authors.values()].sort(
      (a, b) =>
        Number(b.standing === "unsorted") - Number(a.standing === "unsorted") ||
        b.commits - a.commits
    );
  }

  async authors(): Promise<AuthorsView> {
    const [workspace, code] = await Promise.all([
      loadWorkspace(this.prisma),
      this.code(),
    ]);
    return {
      authors: await this.loadAuthors(workspace, code),
      freshness: await this.refresh.freshness(["code"]),
    };
  }

  /** Records what the lead said of each Author; "unsorted" takes it back. */
  async sortAuthors(sortings: AuthorSorting[]): Promise<AuthorsView> {
    const memberIds = [
      ...new Set(sortings.flatMap((sorting) => sorting.memberId ?? [])),
    ];
    const members = await this.prisma.member.findMany({
      where: { id: { in: memberIds } },
      select: { id: true },
    });
    if (members.length !== memberIds.length) {
      throw new NotFoundException("That Member no longer exists.");
    }
    const { authors } = await this.authors();
    const names = new Map(authors.map((author) => [author.email, author.name]));
    await this.prisma.$transaction(
      sortings.map((sorting) => {
        if (sorting.standing === "unsorted") {
          return this.prisma.author.deleteMany({
            where: { email: sorting.email },
          });
        }
        const fields = {
          name: names.get(sorting.email) ?? sorting.email,
          standing: TO_ROW[sorting.standing],
          memberId: sorting.memberId,
        };
        return this.prisma.author.upsert({
          where: { email: sorting.email },
          create: { email: sorting.email, ...fields },
          update: fields,
        });
      })
    );
    return this.authors();
  }

  // ── Areas ─────────────────────────────────────────────────────────────────

  private areasOf(
    stored: Area[] | undefined,
    code: CodeRepository | undefined
  ): { areas: Area[]; proposed: boolean } {
    if (stored?.length) return { areas: stored, proposed: false };
    return {
      areas: proposeAreas(code?.folders.map((folder) => folder.path) ?? []),
      proposed: true,
    };
  }

  private async storedAreas(): Promise<Map<string, Area[]>> {
    const rows = await this.prisma.area.findMany({
      orderBy: { position: "asc" },
    });
    const byRepository = new Map<string, Area[]>();
    for (const row of rows) {
      const list = byRepository.get(row.repositoryId) ?? [];
      list.push({ name: row.name, paths: row.paths });
      byRepository.set(row.repositoryId, list);
    }
    return byRepository;
  }

  async areas(repositoryId: string): Promise<RepositoryAreas> {
    const repository = await this.prisma.repository.findUnique({
      where: { id: repositoryId },
      select: { id: true },
    });
    if (!repository) throw new NotFoundException("No such Repository.");
    const [stored, code] = await Promise.all([this.storedAreas(), this.code()]);
    const read = code?.repositories[repositoryId];
    return {
      repositoryId,
      ...this.areasOf(stored.get(repositoryId), read),
      folders: read?.folders.map((folder) => folder.path).filter(Boolean) ?? [],
    };
  }

  /** The lead's own Areas for a Repository. None: back to what teamwise proposes. */
  async replaceAreas(
    repositoryId: string,
    areas: Area[]
  ): Promise<RepositoryAreas> {
    await this.areas(repositoryId);
    await this.prisma.$transaction([
      this.prisma.area.deleteMany({ where: { repositoryId } }),
      this.prisma.area.createMany({
        data: areas.map((area, position) => ({
          repositoryId,
          name: area.name,
          paths: area.paths,
          position,
        })),
      }),
    ]);
    return this.areas(repositoryId);
  }

  // ── Technical debt ────────────────────────────────────────────────────────

  private repositoryDebt(
    repository: WorkspaceRepository,
    read: CodeRepository | undefined,
    context: {
      settings: Settings;
      stored: Area[] | undefined;
      standingOf: Map<string, { standing: AuthorStanding; person: string }>;
      states: Map<
        string,
        {
          standing: "TRACKED" | "ACCEPTED";
          reason: string | null;
          issueKey: string | null;
          baseline: unknown;
        }
      >;
      problem: string | null;
    }
  ): RepositoryDebt {
    const base = {
      repositoryId: repository.id,
      ...naming(repository),
      gitlabPath: repository.gitlabPath,
      webUrl: repository.webUrl,
    };
    if (!read) {
      return {
        ...base,
        code: null,
        problem: context.problem,
        areasProposed: !context.stored?.length,
        areas: [],
        findings: [],
      };
    }
    const { areas, proposed } = this.areasOf(context.stored, read);
    const areaOf = areaFinder(areas);
    const { hotspotChanges, markerCount } = context.settings.thresholds;

    const toFinding = (file: CodeFile): Finding | null => {
      const hot = file.changes >= hotspotChanges;
      if (!hot && file.markers < markerCount) return null;
      const fixes = file.fixes.reduce((sum, fix) => sum + fix.changes, 0);
      // One person under two addresses is one person.
      const people = new Map<string, AuthorStanding>();
      for (const email of file.authors) {
        const known = context.standingOf.get(email);
        if (known?.standing === "ignored") continue;
        people.set(known?.person ?? email, known?.standing ?? "unsorted");
      }
      const count = (standing: AuthorStanding) =>
        [...people.values()].filter((value) => value === standing).length;

      const key = findingKey(repository.id, file.path);
      const state = context.states.get(key);
      const baseline = readBaseline(state?.baseline);
      const worsened =
        state?.standing === "ACCEPTED" &&
        baseline !== null &&
        hasWorsened(baseline, {
          changes: file.changes,
          fixes,
          markers: file.markers,
        });
      return {
        key,
        kind: hot ? "hotspot" : "markers",
        repositoryId: repository.id,
        path: file.path,
        area: areaOf(file.path),
        url: repository.webUrl
          ? `${repository.webUrl}/-/blob/${encodeURIComponent(read.branch)}/${file.path
              .split("/")
              .map(encodeURIComponent)
              .join("/")}`
          : null,
        lines: file.lines,
        changes: file.changes,
        churn: file.churn,
        fixes,
        fixKeys: file.fixes.map((fix) => fix.key),
        people: {
          total: people.size,
          left: count("left"),
          unsorted: count("unsorted"),
        },
        lastChangedAt: file.lastChangedAt,
        markers: file.markers,
        samples: file.samples,
        heat: heatOf({ changes: file.changes, lines: file.lines, fixes }),
        state:
          state?.standing === "TRACKED"
            ? "tracked"
            : state?.standing === "ACCEPTED" && !worsened
              ? "accepted"
              : "open",
        reason: state?.reason ?? null,
        issueKey: state?.issueKey ?? null,
        issueUrl: state?.issueKey ? this.links.issue(state.issueKey) : null,
        worsened,
      };
    };

    const findings = read.files
      .flatMap((file) => toFinding(file) ?? [])
      .sort((a, b) => b.heat - a.heat || b.markers - a.markers);

    const totals = new Map<string, AreaDebt>();
    const totalOf = (name: string) => {
      let total = totals.get(name);
      if (!total) {
        total = {
          name,
          files: 0,
          lines: 0,
          changes: 0,
          fixes: 0,
          markers: 0,
          open: 0,
        };
        totals.set(name, total);
      }
      return total;
    };
    for (const area of areas) totalOf(area.name);
    for (const folder of read.folders) {
      const total = totalOf(areaOf(folder.path ? `${folder.path}/.` : "."));
      total.files += folder.files;
      total.lines += folder.lines;
    }
    for (const file of read.files) {
      const total = totalOf(areaOf(file.path));
      total.changes += file.changes;
      total.fixes += file.fixes.reduce((sum, fix) => sum + fix.changes, 0);
      total.markers += file.markers;
    }
    for (const finding of findings) {
      if (finding.state === "open") totalOf(finding.area).open += 1;
    }

    return {
      ...base,
      code: {
        branch: read.branch,
        commits: read.commits,
        files: read.folders.reduce((sum, folder) => sum + folder.files, 0),
        lines: read.folders.reduce((sum, folder) => sum + folder.lines, 0),
        lastCommitAt: read.lastCommitAt,
      },
      problem: context.problem,
      areasProposed: proposed,
      areas: [...totals.values()]
        .filter((area) => area.files > 0 || area.name !== NO_AREA)
        .sort((a, b) => b.changes - a.changes || a.name.localeCompare(b.name)),
      findings,
    };
  }

  async debt(): Promise<DebtView> {
    const [settings, workspace, code, stored, states] = await Promise.all([
      this.settings.get(),
      loadWorkspace(this.prisma),
      this.code(),
      this.storedAreas(),
      this.prisma.findingState.findMany(),
    ]);
    const [authors, freshness] = await Promise.all([
      this.loadAuthors(workspace, code),
      this.refresh.freshness(["code"]),
    ]);
    const standingOf = new Map(
      authors.map((author) => [
        author.email,
        { standing: author.standing, person: author.memberId ?? author.email },
      ])
    );
    const problems = freshness[0]?.problems ?? [];
    const context = {
      settings,
      standingOf,
      states: new Map(states.map((state) => [state.key, state])),
    };
    return {
      windowDays: code?.windowDays ?? settings.thresholds.codeWindowDays,
      hotspotChanges: settings.thresholds.hotspotChanges,
      markerCount: settings.thresholds.markerCount,
      projects: projectsRead(workspace, "insights")
        .filter((project) => project.repositories.length > 0)
        .map((project) => ({
          projectId: project.id,
          projectName: project.name,
          repositories: project.repositories.map((repository) =>
            this.repositoryDebt(repository, code?.repositories[repository.id], {
              ...context,
              stored: stored.get(repository.id),
              problem:
                problems.find((problem) =>
                  problem.subject.endsWith(` ${repository.gitlabPath}`)
                )?.message ?? null,
            })
          ),
        })),
      excluded: excludedFrom(workspace, "insights"),
      issues: withoutPlaceholders(code?.issues ?? {}, settings.placeholders),
      unsortedAuthors: authors.filter(
        (author) => author.standing === "unsorted"
      ).length,
      freshness,
    };
  }

  // ── Knowledge ─────────────────────────────────────────────────────────────

  /**
   * Who knows which Area, and what that comes to. With `without`, the same
   * worked out as if that Member had Left: a question asked on the screen,
   * of which nothing is kept.
   */
  async knowledge(without: string | null = null): Promise<KnowledgeView> {
    const [settings, workspace, code, stored] = await Promise.all([
      this.settings.get(),
      loadWorkspace(this.prisma),
      this.code(),
      this.storedAreas(),
    ]);
    const [authors, freshness] = await Promise.all([
      this.loadAuthors(workspace, code),
      this.refresh.freshness(["code"]),
    ]);
    const memberOf = new Map(
      workspace.members.map((member) => [member.id, member])
    );
    const asMember = (id: string): KnownPerson => ({
      id,
      memberId: id,
      name: memberOf.get(id)?.displayName ?? "A Member",
      standing: "member",
    });
    const byEmail = new Map<string, KnownPerson>();
    for (const author of authors) {
      if (author.standing === "unsorted") continue;
      byEmail.set(
        author.email,
        author.memberId
          ? asMember(author.memberId)
          : {
              id: author.email,
              memberId: null,
              name: author.name,
              standing: author.standing,
            }
      );
    }
    const nameOf = new Map(
      authors.map((author) => [author.email, author.name])
    );
    const byUsername = new Map(
      workspace.members.flatMap((member) =>
        member.gitlabUsername
          ? [[member.gitlabUsername, asMember(member.id)] as const]
          : []
      )
    );
    const leaving = without ? memberOf.get(without) : undefined;
    if (without && !leaving) {
      throw new NotFoundException("That Member no longer exists.");
    }
    const { ownerSharePercent, secondSharePercent } = settings.thresholds;
    const problems = freshness[0]?.problems ?? [];
    const holding = new Set<string>();
    const suggestions: ReviewSuggestion[] = [];

    const projects = projectsRead(workspace, "insights")
      .filter((project) => project.repositories.length > 0)
      .map((project) => {
        const inTeams = new Set(
          project.teams.flatMap((team) => team.memberIds)
        );
        // A Project with no Team yet draws on every Member.
        const candidates = workspace.members
          .filter((member) => inTeams.size === 0 || inTeams.has(member.id))
          .filter((member) => member.id !== without)
          .map((member) => ({
            memberId: member.id,
            name: member.displayName,
            gitlabUsername: member.gitlabUsername,
          }));
        return {
          projectId: project.id,
          projectName: project.name,
          repositories: project.repositories.map(
            (repository): RepositoryKnowledge => {
              const read = code?.repositories[repository.id];
              const { areas, proposed } = this.areasOf(
                stored.get(repository.id),
                read
              );
              const base = {
                repositoryId: repository.id,
                ...naming(repository),
                gitlabPath: repository.gitlabPath,
                webUrl: repository.webUrl,
                problem:
                  problems.find((problem) =>
                    problem.subject.endsWith(` ${repository.gitlabPath}`)
                  )?.message ?? null,
                areasProposed: proposed,
              };
              if (!read?.knowledge) return { ...base, read: null, areas: [] };

              const known = areaKnowledge(read.knowledge, read.folders, {
                areas,
                byEmail,
                byUsername,
                ownerShare: ownerSharePercent / 100,
                secondShare: secondSharePercent / 100,
                now: Date.now(),
                without,
              }).map((area) => ({
                ...area,
                // An Author nobody sorted is known by address; show the name.
                holders: area.holders.map((holder) => ({
                  ...holder,
                  name: nameOf.get(holder.id) ?? holder.name,
                })),
                owner: area.owner && {
                  ...area.owner,
                  name: nameOf.get(area.owner.id) ?? area.owner.name,
                },
              }));
              for (const area of known) {
                for (const holder of area.holders) {
                  if (holder.memberId) holding.add(holder.memberId);
                }
              }

              const areaOf = areaFinder(areas);
              const waitingOn = new Map<string, number>();
              for (const change of read.knowledge.open) {
                for (const username of change.reviewers) {
                  waitingOn.set(username, (waitingOn.get(username) ?? 0) + 1);
                }
              }
              for (const change of read.knowledge.open) {
                const suggestion = suggestReviewer(
                  change,
                  known,
                  (folder) => areaOf(folder ? `${folder}/.` : "."),
                  candidates,
                  waitingOn
                );
                if (!suggestion) continue;
                suggestions.push({
                  repositoryId: repository.id,
                  reference: change.reference,
                  title: change.title,
                  url: change.url,
                  area: suggestion.area.name,
                  owner: suggestion.area.owner?.name ?? "its owner",
                  suggested: {
                    memberId: suggestion.suggested.memberId,
                    name: suggestion.suggested.name,
                  },
                  reason: suggestion.reason,
                });
              }
              return {
                ...base,
                read: {
                  files: read.knowledge.read,
                  of: read.knowledge.total,
                },
                areas: known,
              };
            }
          ),
        };
      });

    return {
      ownerSharePercent,
      secondSharePercent,
      without: leaving
        ? { memberId: leaving.id, name: leaving.displayName }
        : null,
      members: workspace.members
        .filter((member) => holding.has(member.id) || member.id === without)
        .map((member) => ({ memberId: member.id, name: member.displayName })),
      projects,
      suggestions,
      excluded: excludedFrom(workspace, "insights"),
      unsortedAuthors: authors.filter(
        (author) => author.standing === "unsorted"
      ).length,
      freshness,
    };
  }

  /**
   * One Area as a newcomer would need it described: who still here knows
   * it, its busiest files and what has been changing in it lately.
   */
  async areaBrief(repositoryId: string, name: string) {
    const [view, code, stored] = await Promise.all([
      this.knowledge(),
      this.code(),
      this.storedAreas(),
    ]);
    const repository = view.projects
      .flatMap((project) => project.repositories)
      .find((candidate) => candidate.repositoryId === repositoryId);
    const area = repository?.areas.find((candidate) => candidate.name === name);
    const read = code?.repositories[repositoryId];
    if (!repository || !area || !read) {
      throw new NotFoundException("Teamwise has read no such Area.");
    }
    const areaOf = areaFinder(
      this.areasOf(stored.get(repositoryId), read).areas
    );
    return {
      repository,
      branch: read.branch,
      area,
      files: read.files
        .filter((file) => areaOf(file.path) === name)
        .sort((a, b) => b.changes - a.changes || b.lines - a.lines),
      recent: read.recent.filter((change) =>
        change.folders.some(
          (folder) => areaOf(folder ? `${folder}/.` : ".") === name
        )
      ),
    };
  }

  /** One Repository's debt as the screen shows it now, with how far back it reads. */
  async repositoryDebtOf(
    repositoryId: string
  ): Promise<{ repository: RepositoryDebt; view: DebtView }> {
    const view = await this.debt();
    const repository = view.projects
      .flatMap((project) => project.repositories)
      .find((candidate) => candidate.repositoryId === repositoryId);
    if (!repository) throw new NotFoundException("No such Repository.");
    return { repository, view };
  }

  /** A Finding as the debt screen shows it now. */
  async finding(key: string): Promise<Finding> {
    const view = await this.debt();
    const finding = view.projects
      .flatMap((project) => project.repositories)
      .flatMap((repository) => repository.findings)
      .find((candidate) => candidate.key === key);
    if (!finding) {
      throw new NotFoundException(
        "The code no longer shows that Finding. Refresh the page."
      );
    }
    return finding;
  }

  /** The lead chose to live with a Finding, for a stated reason. */
  async accept(key: string, reason: string): Promise<void> {
    const finding = await this.finding(key);
    if (finding.state === "tracked") {
      throw new BadRequestException(
        `That Finding is tracked by ${finding.issueKey}. Reopen it first.`
      );
    }
    const fields = {
      standing: "ACCEPTED" as const,
      reason,
      issueKey: null,
      baseline: {
        changes: finding.changes,
        fixes: finding.fixes,
        markers: finding.markers,
      } satisfies Baseline,
    };
    await this.prisma.findingState.upsert({
      where: { key },
      create: { key, ...fields },
      update: fields,
    });
  }

  /** The Finding became a Jira issue. */
  async track(key: string, issueKey: string): Promise<void> {
    const fields = {
      standing: "TRACKED" as const,
      issueKey,
      reason: null,
      baseline: undefined,
    };
    await this.prisma.findingState.upsert({
      where: { key },
      create: { key, ...fields },
      update: fields,
    });
  }

  /** The Project a Finding's Repository belongs to, with its Jira projects. */
  async jiraProjectsFor(repositoryId: string): Promise<string[]> {
    const workspace = await loadWorkspace(this.prisma);
    const keysOf = (projects: Workspace["projects"]) => [
      ...new Set(
        projects.flatMap((project) =>
          project.jiraSources
            .filter((source) => source.kind === "PROJECT")
            .map((source) => source.externalId)
        )
      ),
    ];
    const own = keysOf(
      workspace.projects.filter((project) =>
        project.repositories.some(
          (repository) => repository.id === repositoryId
        )
      )
    );
    // A Project set up with boards only names no Jira project of its own.
    return own.length > 0 ? own : keysOf(workspace.projects);
  }

  /** Back to open: neither accepted nor tracked. */
  async reopen(key: string): Promise<void> {
    await this.prisma.findingState.deleteMany({ where: { key } });
  }
}
