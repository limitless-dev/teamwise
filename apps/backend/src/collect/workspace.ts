import type {
  ExcludedRepository,
  Exclusion,
  JiraSourceKind,
} from "@teamwise/contracts";
import { exclusionSchema } from "@teamwise/contracts";

import type { GitlabProjectRef } from "../integrations/gitlab/gitlab.client";
import type { PrismaService } from "../shared/prisma/prisma.service";

export type WorkspaceEnvironment = {
  id: string;
  name: string;
  branch: string;
  isProduction: boolean;
};

export type WorkspaceRepository = {
  id: string;
  /** GitLab's own name for it. */
  name: string;
  /** The lead's own name for it, when they gave one. */
  title: string | null;
  /**
   * What teamwise calls it on a screen: its Title, else GitLab's name, with
   * the Project's name in front when another Repository goes by the same.
   */
  label: string;
  gitlabPath: string;
  gitlabProjectId: number | null;
  webUrl: string | null;
  defaultBranch: string | null;
  coverageBranch: string;
  /** In the order of the lead's list of Categories. */
  categoryIds: string[];
  /** What the lead took it out of; see `reads`. */
  excluded: Exclusion[];
  /** In flow order. */
  environments: WorkspaceEnvironment[];
  deploymentPaths: Array<{
    id: string;
    sourceEnvironmentId: string;
    targetEnvironmentId: string;
  }>;
};

export type WorkspaceMember = {
  id: string;
  displayName: string;
  jiraUsername: string | null;
  gitlabUsername: string | null;
};

export type WorkspaceProject = {
  id: string;
  name: string;
  jiraSources: Array<{
    id: string;
    kind: JiraSourceKind;
    externalId: string;
    name: string;
  }>;
  repositories: WorkspaceRepository[];
  teams: Array<{ id: string; name: string; memberIds: string[] }>;
};

/** Everything the team lead set up: what to collect and how to group it. */
export type Workspace = {
  projects: WorkspaceProject[];
  members: WorkspaceMember[];
};

/** GitLab accepts either; the numeric ID survives a renamed repository. */
export const gitlabRef = (repository: WorkspaceRepository): GitlabProjectRef =>
  repository.gitlabProjectId ?? repository.gitlabPath;

export const allRepositories = (workspace: Workspace) =>
  workspace.projects.flatMap((project) =>
    project.repositories.map((repository) => ({ project, repository }))
  );

/** Whether teamwise reads this of the Repository: the lead has not Excluded it. */
export const reads = (repository: WorkspaceRepository, what: Exclusion) =>
  !repository.excluded.includes(what);

/**
 * The Repositories one kind of reading covers. A collector walks these, and
 * a view lists these, so an Excluded Repository is neither read nor shown.
 */
export const repositoriesRead = (workspace: Workspace, what: Exclusion) =>
  allRepositories(workspace).filter(({ repository }) =>
    reads(repository, what)
  );

/** The same Projects, each with only the Repositories read for `what`. */
export const projectsRead = (
  workspace: Workspace,
  what: Exclusion
): WorkspaceProject[] =>
  workspace.projects.map((project) => ({
    ...project,
    repositories: project.repositories.filter((repository) =>
      reads(repository, what)
    ),
  }));

/** How a view names a Repository. */
export const naming = (repository: WorkspaceRepository) => ({
  name: repository.label,
  titled: repository.title !== null,
});

/** The Repositories left off a screen, for the line that says so. */
export const excludedFrom = (
  workspace: Workspace,
  what: Exclusion
): ExcludedRepository[] =>
  allRepositories(workspace)
    .filter(({ repository }) => !reads(repository, what))
    .map(({ project, repository }) => ({
      repositoryId: repository.id,
      projectId: project.id,
      name: repository.label,
    }));

/**
 * A Repository as text that leaves teamwise or is given to a model: a Title
 * is the lead's own word, so GitLab's path goes beside it.
 */
export const withPath = (repository: {
  name: string;
  titled: boolean;
  gitlabPath: string;
}) =>
  repository.titled
    ? `${repository.name} (${repository.gitlabPath})`
    : repository.name;

/** What a row says a Repository is Excluded from, anything unknown left out. */
export const readExclusions = (stored: string[]): Exclusion[] =>
  exclusionSchema.options.filter((what) => stored.includes(what));

const same = (a: string, b: string) =>
  a.localeCompare(b, undefined, { sensitivity: "base" }) === 0;

export async function loadWorkspace(prisma: PrismaService): Promise<Workspace> {
  const [projects, members] = await Promise.all([
    prisma.project.findMany({
      orderBy: { name: "asc" },
      include: {
        jiraSources: { orderBy: { name: "asc" } },
        teams: { orderBy: { name: "asc" }, include: { members: true } },
        repositories: {
          orderBy: [{ position: "asc" }, { name: "asc" }],
          include: {
            environments: { orderBy: { position: "asc" } },
            deploymentPaths: { include: { source: true, target: true } },
            categories: { include: { category: true } },
          },
        },
      },
    }),
    prisma.member.findMany({ orderBy: { displayName: "asc" } }),
  ]);

  // Two Repositories that would be called the same are told apart by their
  // Project. Titles are unique, so this is about GitLab's names.
  const called = projects.flatMap((project) =>
    project.repositories.map(
      (repository) => repository.title ?? repository.name
    )
  );
  const labelOf = (
    project: { name: string },
    repository: { title: string | null; name: string }
  ) => {
    if (repository.title) return repository.title;
    const shared = called.filter((other) => same(other, repository.name));
    return shared.length > 1
      ? `${project.name} / ${repository.name}`
      : repository.name;
  };

  return {
    members: members.map((member) => ({
      id: member.id,
      displayName: member.displayName,
      jiraUsername: member.jiraUsername,
      gitlabUsername: member.gitlabUsername,
    })),
    projects: projects.map((project) => ({
      id: project.id,
      name: project.name,
      jiraSources: project.jiraSources.map((source) => ({
        id: source.id,
        kind: source.kind,
        externalId: source.externalId,
        name: source.name,
      })),
      teams: project.teams.map((team) => ({
        id: team.id,
        name: team.name,
        memberIds: team.members.map((link) => link.memberId),
      })),
      repositories: project.repositories.map((repository) => ({
        id: repository.id,
        name: repository.name,
        title: repository.title,
        label: labelOf(project, repository),
        gitlabPath: repository.gitlabPath,
        gitlabProjectId: repository.gitlabProjectId,
        webUrl: repository.webUrl,
        defaultBranch: repository.defaultBranch,
        coverageBranch: repository.coverageBranch,
        categoryIds: repository.categories
          .map((link) => link.category)
          .sort((a, b) => a.position - b.position)
          .map((category) => category.id),
        excluded: readExclusions(repository.excluded),
        environments: repository.environments.map((environment) => ({
          id: environment.id,
          name: environment.name,
          branch: environment.branch,
          isProduction: environment.isProduction,
        })),
        deploymentPaths: repository.deploymentPaths
          .sort(
            (a, b) =>
              a.source.position - b.source.position ||
              a.target.position - b.target.position
          )
          .map((path) => ({
            id: path.id,
            sourceEnvironmentId: path.sourceEnvironmentId,
            targetEnvironmentId: path.targetEnvironmentId,
          })),
      })),
    })),
  };
}
