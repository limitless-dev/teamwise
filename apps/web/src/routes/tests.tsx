import { createFileRoute, Link } from "@tanstack/react-router";
import { SettingsIcon } from "lucide-react";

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

import { testsQueryOptions, useTests } from "@/hooks/api/use-dashboards";
import { ProjectHeading } from "@/components/dashboard/markers";
import { Page } from "@/components/layout/page";
import { QueryError } from "@/components/layout/query-error";
import { CategoryGroups } from "@/components/repositories/category-groups";
import { ExcludedNote } from "@/components/repositories/excluded-note";
import { RepositoryFilterBar } from "@/components/repositories/repository-filter-bar";
import { useRepositoryFilters } from "@/components/repositories/repository-filters";
import { RepositoryTestsCard } from "@/components/tests/repository-tests-card";
import { TestsSummary } from "@/components/tests/tests-summary";

function TestsPage() {
  const tests = useTests();
  const view = tests.data;
  const repositories = useRepositoryFilters(view?.projects);
  const projects = repositories.narrow(view?.projects ?? []);
  const hasRepositories = projects.some(
    (project) => project.repositories.length > 0
  );

  return (
    <Page
      className="max-w-6xl"
      title="Tests and coverage"
      description="Test results, run times and coverage from the latest pipeline on each Repository."
      freshness={view?.freshness}
    >
      {tests.isError ? (
        <QueryError error={tests.error} onRetry={() => void tests.refetch()} />
      ) : null}

      {tests.isPending ? (
        <div className="flex flex-col gap-4">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-72 w-full" />
          <Skeleton className="h-72 w-full" />
        </div>
      ) : !view ? null : view.projects.length === 0 &&
        view.excluded.length === 0 ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <SettingsIcon />
            </EmptyMedia>
            <EmptyTitle>No Projects yet</EmptyTitle>
            <EmptyDescription>
              Add a Project with its Repositories to see their tests and
              coverage here.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button render={<Link to="/settings/projects" />}>
              Set up a Project
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <>
          {hasRepositories ? (
            <TestsSummary view={{ ...view, projects }} />
          ) : null}

          <RepositoryFilterBar repositories={repositories} />

          {projects.map((project) => (
            <section key={project.projectId} className="flex flex-col gap-3">
              <ProjectHeading name={project.projectName} />
              {project.repositories.length === 0 ? (
                <p className="text-muted-foreground text-sm">
                  This Project has no Repository yet.{" "}
                  <Link
                    to="/settings/projects/$projectId"
                    params={{ projectId: project.projectId }}
                    className="text-foreground underline underline-offset-4"
                  >
                    Add a Repository
                  </Link>
                </p>
              ) : (
                <CategoryGroups repositories={project.repositories}>
                  {(repository) => (
                    <RepositoryTestsCard
                      key={repository.repositoryId}
                      repository={repository}
                    />
                  )}
                </CategoryGroups>
              )}
            </section>
          ))}

          <ExcludedNote excluded={view.excluded} from="unit tests" />
        </>
      )}
    </Page>
  );
}

export const Route = createFileRoute("/tests")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(testsQueryOptions()),
  component: TestsPage,
});
