import { createFileRoute, Link } from "@tanstack/react-router";
import { InfoIcon, SettingsIcon } from "lucide-react";

import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  Skeleton,
} from "@teamwise/ui";

import { plural } from "@/lib/format";
import { debtQueryOptions, useDebt } from "@/hooks/api/use-insights";
import { ProjectHeading } from "@/components/dashboard/markers";
import { DebtSummary } from "@/components/insights/debt-summary";
import { RepositoryDebtCard } from "@/components/insights/repository-debt-card";
import { Page } from "@/components/layout/page";
import { QueryError } from "@/components/layout/query-error";
import { CategoryGroups } from "@/components/repositories/category-groups";
import { ExcludedNote } from "@/components/repositories/excluded-note";
import { RepositoryFilterBar } from "@/components/repositories/repository-filter-bar";
import { useRepositoryFilters } from "@/components/repositories/repository-filters";

function DebtPage() {
  const debt = useDebt();
  const view = debt.data;
  const repositories = useRepositoryFilters(view?.projects);
  const projects = repositories.narrow(view?.projects ?? []);

  return (
    <Page
      className="max-w-7xl"
      title="Technical debt"
      description={
        view
          ? `Files that changed ${view.hotspotChanges} times or more in the last ${view.windowDays} days, or hold ${view.markerCount} or more TODO and FIXME notes, ordered by how often they change, their size and the Fixes they needed.`
          : "Files that change often, needed Fixes or are full of notes, worked out from each Repository's history."
      }
      freshness={view?.freshness}
    >
      {debt.isError ? (
        <QueryError error={debt.error} onRetry={() => void debt.refetch()} />
      ) : null}

      {debt.isPending ? (
        <div className="flex flex-col gap-4">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-96 w-full" />
        </div>
      ) : !view ? null : view.projects.length === 0 &&
        view.excluded.length === 0 ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <SettingsIcon />
            </EmptyMedia>
            <EmptyTitle>No Repositories yet</EmptyTitle>
            <EmptyDescription>
              Add a Project with its Repositories. Teamwise clones each one and
              reads its history for what stands out.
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
          <DebtSummary view={{ ...view, projects }} />

          {view.unsortedAuthors > 0 ? (
            <Alert variant="info">
              <InfoIcon />
              <AlertTitle>
                {plural(view.unsortedAuthors, "Author is", "Authors are")} not
                sorted yet
              </AlertTitle>
              <AlertDescription>
                <p>
                  Until you say who is a Member, who has left and who is a bot,
                  &ldquo;Changed by&rdquo; counts addresses rather than people
                  and cannot tell you whose knowledge has gone.{" "}
                  <Link
                    to="/settings/authors"
                    className="text-foreground underline underline-offset-4"
                  >
                    Sort the Authors
                  </Link>
                </p>
              </AlertDescription>
            </Alert>
          ) : null}

          <RepositoryFilterBar repositories={repositories} />

          {projects.map((project) => (
            <section key={project.projectId} className="flex flex-col gap-3">
              <ProjectHeading name={project.projectName} />
              <CategoryGroups repositories={project.repositories}>
                {(repository) => (
                  <RepositoryDebtCard
                    key={repository.repositoryId}
                    repository={repository}
                    issues={view.issues}
                    windowDays={view.windowDays}
                  />
                )}
              </CategoryGroups>
            </section>
          ))}

          <ExcludedNote excluded={view.excluded} from="Insights" />
        </>
      )}
    </Page>
  );
}

export const Route = createFileRoute("/insights/debt")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(debtQueryOptions()),
  component: DebtPage,
});
