import { createFileRoute, Link } from "@tanstack/react-router";
import { TagIcon } from "lucide-react";

import {
  Button,
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  Skeleton,
} from "@teamwise/ui";

import { releasesQueryOptions, useReleases } from "@/hooks/api/use-dashboards";
import { ProjectHeading } from "@/components/dashboard/markers";
import { Page } from "@/components/layout/page";
import { QueryError } from "@/components/layout/query-error";
import { JiraVersionsCard } from "@/components/releases/jira-versions-card";
import { ReleaseStatistics } from "@/components/releases/release-statistics";
import { RepositoryReleasesCard } from "@/components/releases/repository-releases-card";
import { CategoryGroups } from "@/components/repositories/category-groups";
import { ExcludedNote } from "@/components/repositories/excluded-note";
import { RepositoryFilterBar } from "@/components/repositories/repository-filter-bar";
import { useRepositoryFilters } from "@/components/repositories/repository-filters";

function ReleasesPage() {
  const releases = useReleases();
  const view = releases.data;
  const repositories = useRepositoryFilters(view?.projects);
  const projects = repositories.narrow(view?.projects ?? []);
  const someUncounted = projects.some((project) =>
    project.repositories.some((repository) =>
      repository.releases.some((release) => release.commitCount === null)
    )
  );

  return (
    <Page
      className="max-w-6xl"
      title="Releases"
      description="A Release is a tag on a Repository, created when the team ships to production. Teamwise counts the tags in GitLab; it cannot see production itself."
      freshness={view?.freshness}
    >
      {releases.isError ? (
        <QueryError
          error={releases.error}
          onRetry={() => void releases.refetch()}
        />
      ) : null}

      {releases.isPending ? (
        <div className="flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Skeleton className="h-36 w-full" />
            <Skeleton className="h-36 w-full" />
            <Skeleton className="h-36 w-full" />
            <Skeleton className="h-36 w-full" />
          </div>
          <Skeleton className="h-72 w-full" />
        </div>
      ) : !view ? null : view.projects.length === 0 &&
        view.excluded.length === 0 ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <TagIcon />
            </EmptyMedia>
            <EmptyTitle>No Releases to count yet</EmptyTitle>
            <EmptyDescription>
              Add a Repository to a Project and teamwise reads its tags. Add a
              Jira Source to see Jira&apos;s versions beside them.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button render={<Link to="/settings/projects" />}>
              Open Projects
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <>
          <ReleaseStatistics projects={projects} />
          <RepositoryFilterBar repositories={repositories} />
          {projects.map((project) => (
            <section key={project.projectId} className="flex flex-col gap-3">
              <ProjectHeading name={project.projectName} />
              {project.repositories.length === 0 ? (
                <p className="text-muted-foreground text-sm">
                  This Project has no Repositories, so it has no Releases.
                </p>
              ) : (
                <CategoryGroups repositories={project.repositories}>
                  {(repository) => (
                    <RepositoryReleasesCard
                      key={repository.repositoryId}
                      repository={repository}
                      issues={view.issues}
                    />
                  )}
                </CategoryGroups>
              )}
              <JiraVersionsCard versions={project.versions} />
            </section>
          ))}
          <ExcludedNote excluded={view.excluded} from="Releases" />
          {someUncounted ? (
            <p className="text-muted-foreground text-xs text-pretty">
              A Release listed without a commit count was not measured. Teamwise
              measures the newest few Releases of each Repository, and the
              earliest Release has nothing before it to compare with.
            </p>
          ) : null}
        </>
      )}
    </Page>
  );
}

export const Route = createFileRoute("/releases")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(releasesQueryOptions()),
  component: ReleasesPage,
});
