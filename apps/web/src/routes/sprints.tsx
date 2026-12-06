import { useState } from "react";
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
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@teamwise/ui";

import { sprintsQueryOptions, useSprints } from "@/hooks/api/use-dashboards";
import { Page } from "@/components/layout/page";
import { QueryError } from "@/components/layout/query-error";
import { ProjectSprints } from "@/components/sprints/project-sprints";
import { SprintsJiraProvider } from "@/components/sprints/sprints-context";

function SprintsPage() {
  const sprints = useSprints();
  const [chosen, setChosen] = useState<string | null>(null);

  const view = sprints.data;
  const projects = view?.projects ?? [];
  // A Project that has since been removed falls back to the first one.
  const projectId =
    projects.find((project) => project.projectId === chosen)?.projectId ??
    projects[0]?.projectId;

  return (
    <Page
      className="max-w-7xl"
      title="Sprints and workload"
      description={
        view
          ? `How each active sprint is going, what is planned next and waits in the Backlog, and what each person is carrying. An issue counts as stalled when it is in progress, with no status change for over ${view.stalledAfterDays} days.`
          : "How each active sprint is going, what is planned next, and what each person is carrying."
      }
      freshness={view?.freshness}
    >
      {sprints.isError ? (
        <QueryError
          error={sprints.error}
          onRetry={() => void sprints.refetch()}
        />
      ) : null}

      {sprints.isPending ? (
        <div className="flex flex-col gap-4">
          <Skeleton className="h-9 w-48" />
          <Skeleton className="h-72 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      ) : !view ? null : projects.length === 0 ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <SettingsIcon />
            </EmptyMedia>
            <EmptyTitle>No Projects yet</EmptyTitle>
            <EmptyDescription>
              Add a Project with a Jira Source to see its sprints here, and
              Teams with Members to see their workload.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button render={<Link to="/settings/projects" />}>
              Set up a Project
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <SprintsJiraProvider value={{ qaField: view.qaField }}>
          {projects.length === 1 ? (
            <ProjectSprints project={projects[0]!} />
          ) : (
            <Tabs
              className="gap-6"
              value={projectId}
              onValueChange={(value) => {
                setChosen(value as string);
              }}
            >
              <TabsList aria-label="Project">
                {projects.map((project) => (
                  <TabsTrigger
                    key={project.projectId}
                    value={project.projectId}
                  >
                    {project.projectName}
                  </TabsTrigger>
                ))}
              </TabsList>
              {projects.map((project) => (
                <TabsContent key={project.projectId} value={project.projectId}>
                  <ProjectSprints project={project} headingHidden />
                </TabsContent>
              ))}
            </Tabs>
          )}
        </SprintsJiraProvider>
      )}
    </Page>
  );
}

export const Route = createFileRoute("/sprints")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(sprintsQueryOptions()),
  component: SprintsPage,
});
