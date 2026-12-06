import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { SettingsIcon } from "lucide-react";

import type { Vulnerability } from "@teamwise/contracts";
import {
  Button,
  ContentSwitcher,
  ContentSwitcherItem,
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  Skeleton,
  Tabs,
} from "@teamwise/ui";

import {
  useVulnerabilities,
  vulnerabilitiesQueryOptions,
} from "@/hooks/api/use-dashboards";
import { useRepositoryLookup } from "@/hooks/api/use-repositories";
import { useFilters, type Facet } from "@/hooks/use-table";
import { ProjectHeading } from "@/components/dashboard/markers";
import {
  FilterResults,
  TableFiltration,
} from "@/components/dashboard/table-filters";
import { Page } from "@/components/layout/page";
import { QueryError } from "@/components/layout/query-error";
import { CategoryGroups } from "@/components/repositories/category-groups";
import { ExcludedNote } from "@/components/repositories/excluded-note";
import { repositoryFacets } from "@/components/repositories/repository-filters";
import { RepositoryVulnerabilitiesCard } from "@/components/vulnerabilities/repository-vulnerabilities-card";
import { VulnerabilitiesSummary } from "@/components/vulnerabilities/vulnerabilities-summary";
import {
  SEVERITIES,
  SEVERITY_LABEL,
  STATE_LABEL,
  type VulnerabilityFilter,
} from "@/components/vulnerabilities/vulnerability-helpers";

/** One vulnerability with where it was found, for the screen's filters. */
type Listed = { vulnerability: Vulnerability; repositoryId: string };

/** What the vulnerabilities of every Repository can be filtered by. */
const FACETS = {
  severity: {
    label: "Severity",
    of: ({ vulnerability }) => SEVERITY_LABEL[vulnerability.severity],
    order: SEVERITIES.map((severity) => SEVERITY_LABEL[severity]),
  },
  state: {
    label: "State",
    of: ({ vulnerability }) => STATE_LABEL[vulnerability.state],
    order: Object.values(STATE_LABEL),
  },
  dependency: {
    label: "Dependency",
    of: ({ vulnerability }) => vulnerability.dependency,
    none: "Not named",
  },
} satisfies Record<string, Facet<Listed>>;

function VulnerabilitiesPage() {
  const quality = useVulnerabilities();
  const [filter, setFilter] = useState<VulnerabilityFilter>("open");

  const view = quality.data;
  const projects = view?.projects ?? [];
  // Every vulnerability the open-or-all choice lets through, in one list,
  // so one set of filters covers all the Repositories.
  const listed = useMemo(
    () =>
      (view?.projects ?? []).flatMap((project) =>
        project.repositories.flatMap((repository) =>
          (repository.vulnerabilities?.packages ?? []).flatMap((package_) =>
            package_.vulnerabilities
              .filter(
                (vulnerability) =>
                  filter === "all" || vulnerability.state === "open"
              )
              .map((vulnerability): Listed => ({
                vulnerability,
                repositoryId: repository.repositoryId,
              }))
          )
        )
      ),
    [view, filter]
  );
  const lookup = useRepositoryLookup();
  const facets = useMemo(() => {
    const { severity, state, dependency } = FACETS;
    const { repository, category } = repositoryFacets<Listed>(
      lookup,
      (found) => found.repositoryId
    );
    return { severity, state, repository, category, dependency };
  }, [lookup]);
  const filters = useFilters(listed, facets, lookup);
  // A Repository the Repository and Category filters leave out is not drawn
  // at all, rather than drawn with nothing in it.
  const repositoryIds =
    filters.group("repository")?.selected.length ||
    filters.group("category")?.selected.length
      ? new Set(filters.filtered.map((found) => found.repositoryId))
      : null;
  const shown = useMemo(
    () => new Set(filters.filtered.map(({ vulnerability }) => vulnerability)),
    [filters.filtered]
  );
  const hasRepositories = projects.some(
    (project) => project.repositories.length > 0
  );

  return (
    <Page
      className="max-w-6xl"
      title="Vulnerabilities"
      description="What GitLab's dependency scanning found in each Package of each Repository: what is still open, and what has been resolved or dismissed."
      freshness={view?.freshness}
    >
      {quality.isError ? (
        <QueryError
          error={quality.error}
          onRetry={() => void quality.refetch()}
        />
      ) : null}

      {quality.isPending ? (
        <div className="flex flex-col gap-4">
          <Skeleton className="h-5 w-96 max-w-full" />
          <Skeleton className="h-56 w-full" />
          <Skeleton className="h-56 w-full" />
        </div>
      ) : !view ? null : projects.length === 0 && view.excluded.length === 0 ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <SettingsIcon />
            </EmptyMedia>
            <EmptyTitle>No Projects yet</EmptyTitle>
            <EmptyDescription>
              Add a Project with its Repositories to see their vulnerabilities
              here.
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
          {hasRepositories ? <VulnerabilitiesSummary view={view} /> : null}

          {hasRepositories ? (
            <div className="flex flex-wrap items-center justify-end gap-x-6 gap-y-3">
              <div className="flex items-center gap-2">
                <span id="vulnerability-filter" className="text-sm">
                  Vulnerabilities listed
                </span>
                <Tabs
                  value={filter}
                  onValueChange={(value) => {
                    setFilter(value as VulnerabilityFilter);
                  }}
                >
                  <ContentSwitcher
                    size="sm"
                    aria-labelledby="vulnerability-filter"
                  >
                    <ContentSwitcherItem value="open">
                      Open only
                    </ContentSwitcherItem>
                    <ContentSwitcherItem value="all">All</ContentSwitcherItem>
                  </ContentSwitcher>
                </Tabs>
                <TableFiltration filters={filters} size="sm" />
              </div>
            </div>
          ) : null}

          <FilterResults
            filters={filters}
            shown={filters.filtered.length}
            total={listed.length}
            noun="vulnerabilities"
          />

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
                <CategoryGroups
                  repositories={project.repositories.filter(
                    (repository) =>
                      repositoryIds?.has(repository.repositoryId) ?? true
                  )}
                >
                  {(repository) => (
                    <RepositoryVulnerabilitiesCard
                      key={repository.repositoryId}
                      repository={repository}
                      shown={shown}
                    />
                  )}
                </CategoryGroups>
              )}
            </section>
          ))}

          <ExcludedNote excluded={view.excluded} from="vulnerabilities" />
        </>
      )}
    </Page>
  );
}

export const Route = createFileRoute("/vulnerabilities")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(vulnerabilitiesQueryOptions()),
  component: VulnerabilitiesPage,
});
