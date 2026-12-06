import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from "@nestjs/common";

import type {
  JiraSource,
  JiraSourceData,
  ProjectData,
  ProjectDetail,
  ProjectSummary,
  Repository,
  RepositoryData,
  RepositoryDirectory,
  RepositoryFlowData,
  RepositoryUpdate,
  Team,
  TeamData,
} from "@teamwise/contracts";

import { allRepositories, loadWorkspace } from "../../collect/workspace";
import { GitlabClient } from "../../integrations/gitlab/gitlab.client";
import type { GitlabProject } from "../../integrations/gitlab/gitlab.schemas";
import { IntegrationError } from "../../integrations/http/integration-error";
import { JiraClient } from "../../integrations/jira/jira.client";
import { PrismaService } from "../../shared/prisma/prisma.service";
import { SettingsService } from "../settings/settings.service";
import {
  projectDetailInclude,
  repositoryInclude,
  toCategory,
  toJiraSource,
  toProjectDetail,
  toRepository,
  toTeam,
} from "./project.mapper";

/**
 * Raised when Jira or GitLab could not confirm that something exists. The
 * web app offers to save it anyway (`allowUnverified`), which matters while
 * the systems are unreachable.
 */
function unverified(what: string, error: IntegrationError) {
  return new UnprocessableEntityException({
    statusCode: 422,
    code:
      error.kind === "not_found" ? "not_found_remotely" : "could_not_verify",
    message:
      error.kind === "not_found"
        ? `${what} was not found, or your account cannot see it.`
        : `${what} could not be checked: ${error.message}`,
  });
}

/** What a successful read of the GitLab project settles about a Repository. */
const confirmedRepository = (project: GitlabProject) => ({
  gitlabProjectId: project.id,
  // GitLab's own spelling of the path (it matches case-insensitively).
  gitlabPath: project.path_with_namespace,
  name: project.name,
  webUrl: project.web_url,
  defaultBranch: project.default_branch ?? null,
  verifiedAt: new Date(),
});

/** The same name to a reader, whatever its capitals or accents. */
const same = (a: string, b: string) =>
  a.localeCompare(b, undefined, { sensitivity: "base" }) === 0;

const jiraSourceLabel = (kind: "PROJECT" | "BOARD", externalId: string) =>
  kind === "PROJECT"
    ? `Jira project "${externalId}"`
    : `Jira board ${externalId}`;

@Injectable()
export class ProjectsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jira: JiraClient,
    private readonly gitlab: GitlabClient,
    private readonly settings: SettingsService
  ) {}

  // ── Projects ──────────────────────────────────────────────────────────────

  async list(): Promise<ProjectSummary[]> {
    const rows = await this.prisma.project.findMany({
      include: {
        _count: {
          select: { teams: true, jiraSources: true, repositories: true },
        },
      },
      orderBy: { name: "asc" },
    });
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      description: row.description,
      counts: row._count,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
    }));
  }

  async get(id: string): Promise<ProjectDetail> {
    const row = await this.prisma.project.findUnique({
      where: { id },
      include: projectDetailInclude,
    });
    if (!row) throw new NotFoundException("That Project no longer exists.");
    return toProjectDetail(row);
  }

  async create(data: ProjectData): Promise<ProjectDetail> {
    const row = await this.prisma.project.create({
      data,
      include: projectDetailInclude,
    });
    return toProjectDetail(row);
  }

  async update(id: string, data: ProjectData): Promise<ProjectDetail> {
    const row = await this.prisma.project.update({
      where: { id },
      data,
      include: projectDetailInclude,
    });
    return toProjectDetail(row);
  }

  async remove(id: string): Promise<void> {
    await this.prisma.project.delete({ where: { id } });
  }

  // ── Teams ─────────────────────────────────────────────────────────────────

  async createTeam(projectId: string, data: TeamData): Promise<Team> {
    await this.assertProject(projectId);
    const row = await this.prisma.team.create({
      data: {
        projectId,
        name: data.name,
        members: { create: data.memberIds.map((memberId) => ({ memberId })) },
      },
      include: { members: true },
    });
    return toTeam(row);
  }

  async updateTeam(teamId: string, data: TeamData): Promise<Team> {
    const row = await this.prisma.team.update({
      where: { id: teamId },
      data: {
        name: data.name,
        members: {
          deleteMany: {},
          create: data.memberIds.map((memberId) => ({ memberId })),
        },
      },
      include: { members: true },
    });
    return toTeam(row);
  }

  async removeTeam(teamId: string): Promise<void> {
    await this.prisma.team.delete({ where: { id: teamId } });
  }

  // ── Jira Sources ──────────────────────────────────────────────────────────

  async addJiraSource(
    projectId: string,
    data: JiraSourceData
  ): Promise<JiraSource> {
    await this.assertProject(projectId);
    const externalId =
      data.kind === "PROJECT" ? data.externalId.toUpperCase() : data.externalId;

    let name = externalId;
    let verifiedAt: Date | null = null;
    try {
      const response =
        data.kind === "PROJECT"
          ? await this.jira.getProject(externalId)
          : await this.jira.getBoard(externalId);
      name = response.data.name;
      verifiedAt = new Date();
    } catch (error) {
      if (!(error instanceof IntegrationError)) throw error;
      if (!data.allowUnverified) {
        throw unverified(jiraSourceLabel(data.kind, externalId), error);
      }
    }

    const row = await this.prisma.jiraSource.create({
      data: { projectId, kind: data.kind, externalId, name, verifiedAt },
    });
    return toJiraSource(row);
  }

  /**
   * Asks Jira about a saved Jira Source again. One saved while Jira could
   * not confirm it has no other way to become confirmed short of a whole
   * connection check.
   */
  async recheckJiraSource(id: string): Promise<JiraSource> {
    const source = await this.prisma.jiraSource.findUnique({ where: { id } });
    if (!source) {
      throw new NotFoundException("That Jira Source no longer exists.");
    }
    try {
      const response =
        source.kind === "PROJECT"
          ? await this.jira.getProject(source.externalId)
          : await this.jira.getBoard(source.externalId);
      return await this.jiraSourceConfirmed(id, response.data.name);
    } catch (error) {
      if (!(error instanceof IntegrationError)) throw error;
      throw unverified(jiraSourceLabel(source.kind, source.externalId), error);
    }
  }

  /** Records that Jira answered for this Jira Source, and the name it gave. */
  async jiraSourceConfirmed(id: string, name: string): Promise<JiraSource> {
    const row = await this.prisma.jiraSource.update({
      where: { id },
      data: { name, verifiedAt: new Date() },
    });
    return toJiraSource(row);
  }

  async removeJiraSource(id: string): Promise<void> {
    await this.prisma.jiraSource.delete({ where: { id } });
  }

  // ── Repositories ──────────────────────────────────────────────────────────

  async addRepository(
    projectId: string,
    data: RepositoryData
  ): Promise<Repository> {
    await this.assertProject(projectId);
    const gitlabPath = data.gitlabPath.replace(/^\/+|\/+$/g, "");

    let remote: ReturnType<typeof confirmedRepository> | null = null;
    try {
      const { data: project } = await this.gitlab.getProject(gitlabPath);
      remote = confirmedRepository(project);
    } catch (error) {
      if (!(error instanceof IntegrationError)) throw error;
      if (!data.allowUnverified) {
        throw unverified(`GitLab repository "${gitlabPath}"`, error);
      }
    }

    const coverageBranch =
      data.coverageBranch ?? (await this.settings.get()).defaultCoverageBranch;

    // A new Repository goes last in the lead's order.
    const last = await this.prisma.repository.aggregate({
      where: { projectId },
      _max: { position: true },
    });

    const row = await this.prisma.repository.create({
      data: {
        projectId,
        coverageBranch,
        position: (last._max.position ?? -1) + 1,
        ...(remote ?? {
          gitlabPath,
          name: gitlabPath.split("/").at(-1) ?? gitlabPath,
        }),
      },
      include: repositoryInclude,
    });
    return toRepository(row);
  }

  /**
   * Saves what the lead says of a Repository: its Title, its Categories,
   * its coverage branch and what it is Excluded from. The exclusions are
   * taken as sent; what a Category starts without was laid over them in the
   * form, where the lead could see it.
   */
  async updateRepository(
    id: string,
    data: RepositoryUpdate
  ): Promise<Repository> {
    if (data.title) await this.assertTitleFree(id, data.title);
    const known = await this.prisma.category.count({
      where: { id: { in: data.categoryIds } },
    });
    if (known !== new Set(data.categoryIds).size) {
      throw new NotFoundException("One of those Categories no longer exists.");
    }
    const row = await this.prisma.repository.update({
      where: { id },
      data: {
        title: data.title,
        coverageBranch: data.coverageBranch,
        excluded: data.excluded,
        categories: {
          deleteMany: {},
          create: [...new Set(data.categoryIds)].map((categoryId) => ({
            categoryId,
          })),
        },
      },
      include: repositoryInclude,
    });
    return toRepository(row);
  }

  /**
   * A Title names one Repository on every screen, so no other Repository
   * may have it, as its Title or as the name GitLab gives it.
   */
  private async assertTitleFree(id: string, title: string): Promise<void> {
    const others = await this.prisma.repository.findMany({
      where: { NOT: { id } },
      select: {
        title: true,
        name: true,
        gitlabPath: true,
        project: { select: { name: true } },
      },
    });
    const holder = others.find(
      (other) =>
        (other.title !== null && same(other.title, title)) ||
        same(other.name, title)
    );
    if (!holder) return;
    const where = `${holder.gitlabPath} in ${holder.project.name}`;
    throw new ConflictException({
      statusCode: 409,
      code: "title_taken",
      message: `"${title}" is what ${where} is already called.`,
      issues: [{ path: "title", message: `Already the name of ${where}` }],
    });
  }

  /** Puts a Project's Repositories in the order the lead dragged them into. */
  async orderRepositories(
    projectId: string,
    repositoryIds: string[]
  ): Promise<ProjectDetail> {
    const rows = await this.prisma.repository.findMany({
      where: { projectId },
      select: { id: true },
    });
    const own = new Set(rows.map((row) => row.id));
    if (
      repositoryIds.length !== own.size ||
      new Set(repositoryIds).size !== own.size ||
      !repositoryIds.every((id) => own.has(id))
    ) {
      throw new BadRequestException(
        "The Repositories of this Project have changed. Reload the page and order them again."
      );
    }
    await this.prisma.$transaction(
      repositoryIds.map((id, position) =>
        this.prisma.repository.update({ where: { id }, data: { position } })
      )
    );
    return this.get(projectId);
  }

  /**
   * Every Repository as the screens name it, with its Categories and what
   * it is Excluded from, beside the lead's list of Categories.
   */
  async directory(): Promise<RepositoryDirectory> {
    const [workspace, categories] = await Promise.all([
      loadWorkspace(this.prisma),
      this.prisma.category.findMany({ orderBy: { position: "asc" } }),
    ]);
    return {
      categories: categories.map(toCategory),
      repositories: allRepositories(workspace).map(
        ({ project, repository }) => ({
          repositoryId: repository.id,
          projectId: project.id,
          projectName: project.name,
          name: repository.label,
          titled: repository.title !== null,
          gitlabPath: repository.gitlabPath,
          categoryIds: repository.categoryIds,
          excluded: repository.excluded,
        })
      ),
    };
  }

  /**
   * Asks GitLab about a saved Repository again. One saved while GitLab
   * could not confirm it is missing its GitLab ID, link and default branch
   * until this succeeds.
   */
  async recheckRepository(id: string): Promise<Repository> {
    const repository = await this.prisma.repository.findUnique({
      where: { id },
    });
    if (!repository) {
      throw new NotFoundException("That Repository no longer exists.");
    }
    try {
      const { data: project } = await this.gitlab.getProject(
        repository.gitlabProjectId ?? repository.gitlabPath
      );
      return await this.repositoryConfirmed(id, project);
    } catch (error) {
      if (!(error instanceof IntegrationError)) throw error;
      throw unverified(`GitLab repository "${repository.gitlabPath}"`, error);
    }
  }

  /** Records that GitLab answered for this Repository, and what it said. */
  async repositoryConfirmed(
    id: string,
    project: GitlabProject
  ): Promise<Repository> {
    const row = await this.prisma.repository.update({
      where: { id },
      data: confirmedRepository(project),
      include: repositoryInclude,
    });
    return toRepository(row);
  }

  async removeRepository(id: string): Promise<void> {
    await this.prisma.repository.delete({ where: { id } });
  }

  /**
   * Replaces a Repository's Environments and Deployment Paths in one step.
   * An Environment that keeps its name keeps its identity, so history
   * recorded against it later survives an edit of its branch or order.
   */
  async replaceFlow(
    repositoryId: string,
    flow: RepositoryFlowData
  ): Promise<Repository> {
    const row = await this.prisma.$transaction(async (tx) => {
      const repository = await tx.repository.findUnique({
        where: { id: repositoryId },
        include: { environments: true },
      });
      if (!repository) {
        throw new NotFoundException("That Repository no longer exists.");
      }

      const existingByName = new Map(
        repository.environments.map((e) => [e.name.toLowerCase(), e])
      );
      const keptNames = new Set(
        flow.environments.map((e) => e.name.toLowerCase())
      );

      // Paths are rebuilt from scratch; removed Environments go with them.
      await tx.deploymentPath.deleteMany({ where: { repositoryId } });
      await tx.environment.deleteMany({
        where: {
          repositoryId,
          id: {
            in: repository.environments
              .filter((e) => !keptNames.has(e.name.toLowerCase()))
              .map((e) => e.id),
          },
        },
      });

      const idByName = new Map<string, string>();
      for (const [position, environment] of flow.environments.entries()) {
        const existing = existingByName.get(environment.name.toLowerCase());
        const saved = existing
          ? await tx.environment.update({
              where: { id: existing.id },
              data: { ...environment, position },
            })
          : await tx.environment.create({
              data: { ...environment, position, repositoryId },
            });
        idByName.set(environment.name.toLowerCase(), saved.id);
      }

      await tx.deploymentPath.createMany({
        data: flow.deploymentPaths.map((path) => ({
          repositoryId,
          sourceEnvironmentId: idByName.get(path.source.toLowerCase())!,
          targetEnvironmentId: idByName.get(path.target.toLowerCase())!,
        })),
      });

      return tx.repository.findUniqueOrThrow({
        where: { id: repositoryId },
        include: repositoryInclude,
      });
    });
    return toRepository(row);
  }

  private async assertProject(id: string): Promise<void> {
    const exists = await this.prisma.project.count({ where: { id } });
    if (!exists) throw new NotFoundException("That Project no longer exists.");
  }
}
