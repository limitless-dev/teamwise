import type { JiraSourceKind } from "@teamwise/contracts";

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
  name: string;
  gitlabPath: string;
  gitlabProjectId: number | null;
  webUrl: string | null;
  defaultBranch: string | null;
  coverageBranch: string;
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

export async function loadWorkspace(prisma: PrismaService): Promise<Workspace> {
  const [projects, members] = await Promise.all([
    prisma.project.findMany({
      orderBy: { name: "asc" },
      include: {
        jiraSources: { orderBy: { name: "asc" } },
        teams: { orderBy: { name: "asc" }, include: { members: true } },
        repositories: {
          orderBy: { name: "asc" },
          include: {
            environments: { orderBy: { position: "asc" } },
            deploymentPaths: { include: { source: true, target: true } },
          },
        },
      },
    }),
    prisma.member.findMany({ orderBy: { displayName: "asc" } }),
  ]);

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
        gitlabPath: repository.gitlabPath,
        gitlabProjectId: repository.gitlabProjectId,
        webUrl: repository.webUrl,
        defaultBranch: repository.defaultBranch,
        coverageBranch: repository.coverageBranch,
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
