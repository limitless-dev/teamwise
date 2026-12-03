import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { SettingsIcon } from "lucide-react";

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

import { qualityQueryOptions, useQuality } from "@/hooks/api/use-dashboards";
import { FreshnessBar } from "@/components/dashboard/freshness-bar";
import { ProjectHeading } from "@/components/dashboard/markers";
import { Page } from "@/components/layout/page";
import { QueryError } from "@/components/layout/query-error";
import type { VulnerabilityFilter } from "@/components/quality/quality-helpers";
import { QualitySummary } from "@/components/quality/quality-summary";
import { RepositoryQualityCard } from "@/components/quality/repository-quality-card";

function QualityPage() {
  const quality = useQuality();
  const [filter, setFilter] = useState<VulnerabilityFilter>("open");

  const view = quality.data;
  const projects = view?.projects ?? [];
  const hasRepositories = projects.some(
    (project) => project.repositories.length > 0
  );

  return (
    <Page
      className="max-w-6xl"
      title="Coverage and vulnerabilities"
      description="Test coverage as each Repository's pipelines report it, and the vulnerabilities GitLab's dependency scanning found in each Package: what is still open, and what has been resolved or dismissed."
    >
      {quality.isError ? (
        <QueryError
          error={quality.error}
          onRetry={() => void quality.refetch()}
        />
      ) : null}

      {view ? <FreshnessBar freshness={view.freshness} /> : null}

      {quality.isPending ? (
        <div className="flex flex-col gap-4">
          <Skeleton className="h-5 w-96 max-w-full" />
          <Skeleton className="h-56 w-full" />
          <Skeleton className="h-56 w-full" />
        </div>
      ) : !view ? null : projects.length === 0 ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <SettingsIcon />
            </EmptyMedia>
            <EmptyTitle>No Projects yet</EmptyTitle>
            <EmptyDescription>
              Add a Project with its Repositories to see their coverage and
              vulnerabilities here.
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
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
              <QualitySummary view={view} />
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
              </div>
            </div>
          ) : null}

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
                project.repositories.map((repository) => (
                  <RepositoryQualityCard
                    key={repository.repositoryId}
                    repository={repository}
                    filter={filter}
                  />
                ))
              )}
            </section>
          ))}
        </>
      )}
    </Page>
  );
}

export const Route = createFileRoute("/quality")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(qualityQueryOptions()),
  component: QualityPage,
});
