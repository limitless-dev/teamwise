import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { ChevronRightIcon, FolderKanbanIcon, PlusIcon } from "lucide-react";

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

import { plural } from "@/lib/format";
import { projectsQueryOptions, useProjects } from "@/hooks/api/use-projects";
import { Page } from "@/components/layout/page";
import { QueryError } from "@/components/layout/query-error";
import { ProjectFormDialog } from "@/components/projects/project-form-dialog";

function ProjectsPage() {
  const projects = useProjects();
  const navigate = useNavigate();
  const [creating, setCreating] = useState(false);
  const rows = projects.data ?? [];

  const newButton = (
    <Button
      onClick={() => {
        setCreating(true);
      }}
    >
      <PlusIcon data-icon="inline-start" />
      New Project
    </Button>
  );

  return (
    <Page
      title="Projects"
      description="The bodies of work you lead. Each one groups its Jira Sources, Repositories and Teams."
      actions={newButton}
    >
      {projects.isPending ? (
        <div className="flex flex-col gap-2">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : projects.isError ? (
        <QueryError
          error={projects.error}
          onRetry={() => void projects.refetch()}
        />
      ) : rows.length === 0 ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <FolderKanbanIcon />
            </EmptyMedia>
            <EmptyTitle>No Projects yet</EmptyTitle>
            <EmptyDescription>
              Start with one Project, then attach the Jira project or board it
              uses and its GitLab repositories.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>{newButton}</EmptyContent>
        </Empty>
      ) : (
        <ul className="divide-y rounded-md border">
          {rows.map((project) => (
            <li key={project.id}>
              <Link
                to="/settings/projects/$projectId"
                params={{ projectId: project.id }}
                className="hover:bg-accent active:bg-pressed focus-visible:focus-ring-inset flex items-center gap-4 px-4 py-3 outline-none"
              >
                <div className="min-w-0 flex-1">
                  <div className="font-medium">{project.name}</div>
                  <div className="text-muted-foreground truncate text-sm">
                    {project.description ??
                      [
                        plural(
                          project.counts.repositories,
                          "Repository",
                          "Repositories"
                        ),
                        plural(project.counts.jiraSources, "Jira Source"),
                        plural(project.counts.teams, "Team"),
                      ].join(", ")}
                  </div>
                </div>
                {project.description ? (
                  <div className="text-muted-foreground hidden shrink-0 text-sm tabular-nums sm:block">
                    {plural(
                      project.counts.repositories,
                      "Repository",
                      "Repositories"
                    )}
                    , {plural(project.counts.jiraSources, "Jira Source")},{" "}
                    {plural(project.counts.teams, "Team")}
                  </div>
                ) : null}
                <ChevronRightIcon className="text-muted-foreground size-4 shrink-0" />
              </Link>
            </li>
          ))}
        </ul>
      )}

      <ProjectFormDialog
        open={creating}
        onOpenChange={setCreating}
        onSaved={(project) => {
          void navigate({
            to: "/settings/projects/$projectId",
            params: { projectId: project.id },
          });
        }}
      />
    </Page>
  );
}

export const Route = createFileRoute("/settings/projects/")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(projectsQueryOptions()),
  component: ProjectsPage,
});
