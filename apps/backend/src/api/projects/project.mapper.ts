import type {
  Category,
  JiraSource,
  ProjectDetail,
  Repository,
  Team,
} from "@teamwise/contracts";

import { readExclusions } from "../../collect/workspace";
import type { Prisma } from "../../generated/prisma/client";

export const repositoryInclude = {
  environments: { orderBy: { position: "asc" } },
  deploymentPaths: { include: { source: true, target: true } },
  categories: { include: { category: true } },
} satisfies Prisma.RepositoryInclude;

export const projectDetailInclude = {
  teams: { include: { members: true }, orderBy: { name: "asc" } },
  jiraSources: { orderBy: [{ kind: "asc" }, { externalId: "asc" }] },
  repositories: {
    include: repositoryInclude,
    orderBy: [{ position: "asc" }, { gitlabPath: "asc" }],
  },
} satisfies Prisma.ProjectInclude;

type RepositoryRow = Prisma.RepositoryGetPayload<{
  include: typeof repositoryInclude;
}>;
type ProjectRow = Prisma.ProjectGetPayload<{
  include: typeof projectDetailInclude;
}>;
type TeamRow = Prisma.TeamGetPayload<{ include: { members: true } }>;
type JiraSourceRow = Prisma.JiraSourceGetPayload<object>;

export function toTeam(row: TeamRow): Team {
  return {
    id: row.id,
    name: row.name,
    memberIds: row.members.map((member) => member.memberId),
  };
}

export function toJiraSource(row: JiraSourceRow): JiraSource {
  return {
    id: row.id,
    kind: row.kind,
    externalId: row.externalId,
    name: row.name,
    verifiedAt: row.verifiedAt?.toISOString() ?? null,
  };
}

export function toRepository(row: RepositoryRow): Repository {
  return {
    id: row.id,
    gitlabPath: row.gitlabPath,
    gitlabProjectId: row.gitlabProjectId,
    name: row.name,
    title: row.title,
    webUrl: row.webUrl,
    defaultBranch: row.defaultBranch,
    coverageBranch: row.coverageBranch,
    categoryIds: row.categories
      .map((link) => link.category)
      .sort((a, b) => a.position - b.position)
      .map((category) => category.id),
    excluded: readExclusions(row.excluded),
    verifiedAt: row.verifiedAt?.toISOString() ?? null,
    environments: row.environments.map((environment) => ({
      id: environment.id,
      name: environment.name,
      branch: environment.branch,
      isProduction: environment.isProduction,
      position: environment.position,
    })),
    // In flow order: by where the path starts, then by where it ends.
    deploymentPaths: [...row.deploymentPaths]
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
  };
}

export function toCategory(row: Prisma.CategoryGetPayload<object>): Category {
  return {
    id: row.id,
    name: row.name,
    startsWithout: readExclusions(row.startsWithout),
  };
}

export function toProjectDetail(row: ProjectRow): ProjectDetail {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    teams: row.teams.map(toTeam),
    jiraSources: row.jiraSources.map(toJiraSource),
    repositories: row.repositories.map(toRepository),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
