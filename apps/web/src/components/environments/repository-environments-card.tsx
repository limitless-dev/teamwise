import { Link } from "@tanstack/react-router";

import type {
  IssueDirectory,
  RepositoryEnvironments,
} from "@teamwise/contracts";
import { Card } from "@teamwise/ui";

import { ExternalLink } from "@/components/dashboard/markers";
import { CategoryBadges } from "@/components/repositories/category-badges";

import { DeploymentPathRow } from "./deployment-path-row";
import { EnvironmentStrip } from "./environment-strip";

/** One Repository: its Environments, then the Gap along each Deployment Path. */
export function RepositoryEnvironmentsCard({
  projectId,
  repository,
  issues,
}: {
  projectId: string;
  repository: RepositoryEnvironments;
  issues: IssueDirectory;
}) {
  const nameById = new Map(
    repository.environments.map((environment) => [
      environment.environmentId,
      environment.name,
    ])
  );
  const settingsLink = (text: string) => (
    <Link
      to="/settings/projects/$projectId"
      params={{ projectId }}
      className="text-foreground underline underline-offset-4"
    >
      {text}
    </Link>
  );

  return (
    <Card className="gap-0 py-0">
      <div className="flex flex-col gap-3 p-4">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h3 className="text-base font-semibold">
            <ExternalLink href={repository.webUrl}>
              {repository.name}
            </ExternalLink>
          </h3>
          <span className="text-muted-foreground font-mono text-xs">
            {repository.gitlabPath}
          </span>
          <CategoryBadges
            repositoryId={repository.repositoryId}
            className="self-center"
          />
        </div>
        {repository.environments.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            No Environments are defined for this Repository, so there are no
            branches to follow.{" "}
            {settingsLink("Define them in the Project's settings")}.
          </p>
        ) : (
          <EnvironmentStrip environments={repository.environments} />
        )}
      </div>

      {repository.environments.length === 0 ? null : repository.gaps.length ===
        0 ? (
        <p className="text-muted-foreground border-t px-4 py-3 text-sm">
          No Deployment Path has been measured for this Repository. If none is
          defined, {settingsLink("add one in the Project's settings")}.
        </p>
      ) : (
        <ul
          aria-label="Deployment Paths"
          className="@container divide-y border-t"
        >
          {repository.gaps.map((gap) => (
            <DeploymentPathRow
              key={gap.deploymentPathId}
              gap={gap}
              source={
                nameById.get(gap.sourceEnvironmentId) ?? "Unknown Environment"
              }
              target={
                nameById.get(gap.targetEnvironmentId) ?? "Unknown Environment"
              }
              issues={issues}
            />
          ))}
        </ul>
      )}
    </Card>
  );
}
