import { useState, type ReactNode } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { toast } from "sonner";

import {
  repositoryNameOf,
  type JiraSource,
  type Repository,
  type Team,
} from "@teamwise/contracts";
import {
  Badge,
  Button,
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@teamwise/ui";

import { errorMessage } from "@/lib/api/client";
import { membersQueryOptions, useMembers } from "@/hooks/api/use-members";
import {
  projectQueryOptions,
  useDeleteProject,
  useProject,
  useRemoveFromProject,
  type RemovableKind,
} from "@/hooks/api/use-projects";
import { useOrderRepositories } from "@/hooks/api/use-repositories";
import { useDragOrder } from "@/hooks/use-drag-order";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Page } from "@/components/layout/page";
import { QueryError } from "@/components/layout/query-error";
import { JiraSourceDialog } from "@/components/projects/jira-source-dialog";
import { ProjectFormDialog } from "@/components/projects/project-form-dialog";
import { RepositoryCard } from "@/components/projects/repository-card";
import { RepositoryDialog } from "@/components/projects/repository-dialog";
import { TeamDialog } from "@/components/projects/team-dialog";
import { UnverifiedBadge } from "@/components/projects/unverified-badge";

/** What the user has asked to remove, pending their confirmation. */
type Removal = {
  kind: RemovableKind;
  id: string;
  title: string;
  description: string;
  confirmLabel: string;
};

function Section({
  title,
  description,
  action,
  children,
}: {
  title: string;
  description: string;
  action: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
        <CardAction>{action}</CardAction>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

const Nothing = ({ children }: { children: ReactNode }) => (
  <p className="text-muted-foreground text-sm">{children}</p>
);

function AddButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <Button variant="outline" size="sm" onClick={onClick}>
      <PlusIcon data-icon="inline-start" />
      {label}
    </Button>
  );
}

function ProjectPage() {
  const { projectId } = Route.useParams();
  const navigate = useNavigate();
  const project = useProject(projectId);
  const members = useMembers();
  const deleteProject = useDeleteProject();
  const reorder = useOrderRepositories(projectId);
  const order = useDragOrder(
    (project.data?.repositories ?? []).map((repository) => repository.id),
    (repositoryIds) => {
      reorder.mutate(repositoryIds, {
        onError: (error) => toast.error(errorMessage(error)),
      });
    }
  );

  const [editing, setEditing] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [addingSource, setAddingSource] = useState(false);
  const [addingRepository, setAddingRepository] = useState(false);
  const [teamDialog, setTeamDialog] = useState<{ team?: Team } | null>(null);
  const [removal, setRemoval] = useState<Removal | null>(null);

  // One mutation per kind, so each keeps its own pending state.
  const removers = {
    teams: useRemoveFromProject("teams"),
    "jira-sources": useRemoveFromProject("jira-sources"),
    repositories: useRemoveFromProject("repositories"),
  };

  if (project.isError) {
    return (
      <Page title="Project">
        <QueryError
          error={project.error}
          onRetry={() => void project.refetch()}
        />
      </Page>
    );
  }
  if (!project.data) return null;

  const data = project.data;
  const allMembers = members.data ?? [];
  const memberName = new Map(allMembers.map((m) => [m.id, m.displayName]));

  const removeSource = (source: JiraSource) => {
    setRemoval({
      kind: "jira-sources",
      id: source.id,
      title: `Remove ${source.name}?`,
      description:
        "Teamwise stops reading this Jira Source for this Project. Nothing changes in Jira.",
      confirmLabel: "Remove Jira Source",
    });
  };
  const removeRepository = (repository: Repository) => {
    setRemoval({
      kind: "repositories",
      id: repository.id,
      title: `Remove ${repositoryNameOf(repository)}?`,
      description:
        "Its Environments and Deployment Paths are removed from teamwise too. Nothing changes in GitLab.",
      confirmLabel: "Remove Repository",
    });
  };
  const removeTeam = (team: Team) => {
    setRemoval({
      kind: "teams",
      id: team.id,
      title: `Delete the ${team.name} Team?`,
      description: "Its Members stay; only the grouping is deleted.",
      confirmLabel: "Delete Team",
    });
  };

  return (
    <Page
      title={data.name}
      description={data.description ?? undefined}
      actions={
        <>
          <Button
            variant="outline"
            onClick={() => {
              setEditing(true);
            }}
          >
            <PencilIcon data-icon="inline-start" />
            Edit
          </Button>
          <Button
            variant="destructive"
            onClick={() => {
              setConfirmingDelete(true);
            }}
          >
            Delete
          </Button>
        </>
      }
    >
      <Section
        title="Jira Sources"
        description="The Jira projects and boards whose issues and sprints belong to this Project."
        action={
          <AddButton
            label="Add a Jira Source"
            onClick={() => {
              setAddingSource(true);
            }}
          />
        }
      >
        {data.jiraSources.length === 0 ? (
          <Nothing>
            None yet. Add a project key for issues and versions, and a board for
            sprints.
          </Nothing>
        ) : (
          <ul className="divide-y">
            {data.jiraSources.map((source) => (
              <li
                key={source.id}
                className="flex items-center gap-3 py-2 first:pt-0 last:pb-0"
              >
                <Badge variant="secondary" className="w-16 justify-center">
                  {source.kind === "PROJECT" ? "Project" : "Board"}
                </Badge>
                <div className="min-w-0 flex-1">
                  <span className="font-medium">{source.name}</span>{" "}
                  <span className="text-muted-foreground font-mono text-xs">
                    {source.kind === "PROJECT"
                      ? source.externalId
                      : `ID ${source.externalId}`}
                  </span>
                </div>
                {source.verifiedAt ? null : (
                  <UnverifiedBadge
                    kind="jira-sources"
                    id={source.id}
                    name={source.name}
                  />
                )}
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Remove ${source.name}`}
                  onClick={() => {
                    removeSource(source);
                  }}
                >
                  <Trash2Icon />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section
        title="Repositories"
        description="The GitLab codebases of this Project, in the order every screen lists them: drag one by its handle to move it. Each has its own Environments and Deployment Paths."
        action={
          <AddButton
            label="Add a Repository"
            onClick={() => {
              setAddingRepository(true);
            }}
          />
        }
      >
        {data.repositories.length === 0 ? (
          <Nothing>
            None yet. Add each codebase, for example the backend and each web
            app.
          </Nothing>
        ) : (
          <ul className="flex flex-col gap-3">
            {data.repositories.map((repository) => (
              <RepositoryCard
                key={repository.id}
                repository={repository}
                order={order}
                onRemove={() => {
                  removeRepository(repository);
                }}
              />
            ))}
          </ul>
        )}
      </Section>

      <Section
        title="Teams"
        description="How you group the people working on this Project."
        action={
          <AddButton
            label="Add a Team"
            onClick={() => {
              setTeamDialog({});
            }}
          />
        }
      >
        {data.teams.length === 0 ? (
          <Nothing>None yet.</Nothing>
        ) : (
          <ul className="divide-y">
            {data.teams.map((team) => (
              <li
                key={team.id}
                className="flex items-start gap-3 py-2.5 first:pt-0 last:pb-0"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="font-medium">{team.name}</div>
                  {team.memberIds.length === 0 ? (
                    <div className="text-muted-foreground text-sm">
                      No Members yet.
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-1">
                      {team.memberIds.map((id) => (
                        <Badge key={id} variant="secondary">
                          {memberName.get(id) ?? "Unknown Member"}
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Edit the ${team.name} Team`}
                  onClick={() => {
                    setTeamDialog({ team });
                  }}
                >
                  <PencilIcon />
                </Button>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Delete the ${team.name} Team`}
                  onClick={() => {
                    removeTeam(team);
                  }}
                >
                  <Trash2Icon />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <ProjectFormDialog
        open={editing}
        onOpenChange={setEditing}
        project={data}
      />
      <JiraSourceDialog
        open={addingSource}
        onOpenChange={setAddingSource}
        projectId={data.id}
      />
      <RepositoryDialog
        open={addingRepository}
        onOpenChange={setAddingRepository}
        projectId={data.id}
        existingPaths={data.repositories.map((r) => r.gitlabPath)}
      />
      <TeamDialog
        open={teamDialog !== null}
        onOpenChange={(open) => {
          if (!open) setTeamDialog(null);
        }}
        projectId={data.id}
        team={teamDialog?.team}
        members={allMembers}
      />

      <ConfirmDialog
        open={removal !== null}
        onOpenChange={(open) => {
          if (!open) setRemoval(null);
        }}
        title={removal?.title ?? ""}
        description={removal?.description ?? ""}
        confirmLabel={removal?.confirmLabel ?? "Remove"}
        pending={removal ? removers[removal.kind].isPending : false}
        onConfirm={() => {
          if (!removal) return;
          removers[removal.kind].mutate(removal.id, {
            onSuccess: () => {
              setRemoval(null);
            },
            onError: (error) => toast.error(errorMessage(error)),
          });
        }}
      />
      <ConfirmDialog
        open={confirmingDelete}
        onOpenChange={setConfirmingDelete}
        title={`Delete ${data.name}?`}
        description="Its Jira Sources, Repositories, Environments and Teams are deleted from teamwise. Members are kept. Nothing changes in Jira or GitLab."
        confirmLabel="Delete Project"
        pending={deleteProject.isPending}
        onConfirm={() => {
          deleteProject.mutate(data.id, {
            onSuccess: () => {
              void navigate({ to: "/settings/projects" });
            },
            onError: (error) => toast.error(errorMessage(error)),
          });
        }}
      />
    </Page>
  );
}

export const Route = createFileRoute("/settings/projects/$projectId")({
  loader: ({ context, params }) =>
    Promise.all([
      context.queryClient.ensureQueryData(
        projectQueryOptions(params.projectId)
      ),
      context.queryClient.ensureQueryData(membersQueryOptions()),
    ]),
  component: ProjectPage,
});
