import { createFileRoute, Link } from "@tanstack/react-router";
import { GitBranchIcon } from "lucide-react";

import {
  Button,
  cn,
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  Skeleton,
} from "@teamwise/ui";

import {
  environmentsQueryOptions,
  useEnvironments,
} from "@/hooks/api/use-dashboards";
import { FreshnessBar } from "@/components/dashboard/freshness-bar";
import { ProjectHeading } from "@/components/dashboard/markers";
import {
  summarise,
  type SummaryTone,
} from "@/components/environments/gap-summary";
import { RepositoryEnvironmentsCard } from "@/components/environments/repository-environments-card";
import { Page } from "@/components/layout/page";
import { QueryError } from "@/components/layout/query-error";

const TONE: Record<SummaryTone, string> = {
  plain: "",
  waiting: "text-foreground font-medium",
  behind: "font-medium text-warning",
  failing: "font-medium text-destructive",
};

function EnvironmentsPage() {
  const environments = useEnvironments();
  const view = environments.data;

  return (
    <Page
      className="max-w-6xl"
      title="Environments"
      description="How far apart the branches of each Repository are along its Promotion Paths, and what the latest pipeline on each branch said. Teamwise reads branches and pipelines; it cannot see what is running."
    >
      {environments.isError ? (
        <QueryError
          error={environments.error}
          onRetry={() => void environments.refetch()}
        />
      ) : null}

      {view ? <FreshnessBar freshness={view.freshness} /> : null}

      {environments.isPending ? (
        <div className="flex flex-col gap-4">
          <Skeleton className="h-5 w-2/3" />
          <Skeleton className="h-72 w-full" />
          <Skeleton className="h-72 w-full" />
        </div>
      ) : !view ? null : view.projects.length === 0 ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <GitBranchIcon />
            </EmptyMedia>
            <EmptyTitle>No Repositories to follow yet</EmptyTitle>
            <EmptyDescription>
              Add a Repository to a Project, then define its Environments and
              the Promotion Paths between them.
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
          <p className="text-muted-foreground text-sm text-pretty tabular-nums">
            {summarise(view).map((part, index) => (
              <span key={index} className={cn(TONE[part.tone])}>
                {part.text}
              </span>
            ))}
          </p>
          {view.projects.map((project) => (
            <section key={project.projectId} className="flex flex-col gap-3">
              <ProjectHeading name={project.projectName} />
              {project.repositories.map((repository) => (
                <RepositoryEnvironmentsCard
                  key={repository.repositoryId}
                  projectId={project.projectId}
                  repository={repository}
                  issues={view.issues}
                />
              ))}
            </section>
          ))}
        </>
      )}
    </Page>
  );
}

export const Route = createFileRoute("/environments")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(environmentsQueryOptions()),
  component: EnvironmentsPage,
});
