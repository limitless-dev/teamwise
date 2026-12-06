import { useState } from "react";
import {
  ArrowRightIcon,
  ExternalLinkIcon,
  GitBranchIcon,
  GripVerticalIcon,
  PencilIcon,
  Trash2Icon,
} from "lucide-react";

import {
  EXCLUSIONS,
  repositoryNameOf,
  type Repository,
} from "@teamwise/contracts";
import { Badge, Button } from "@teamwise/ui";

import type { DragOrder } from "@/hooks/use-drag-order";
import { CategoryBadges } from "@/components/repositories/category-badges";

import { FlowEditorDialog } from "./flow-editor-dialog";
import { RepositoryEditDialog } from "./repository-edit-dialog";
import { UnverifiedBadge } from "./unverified-badge";

export function RepositoryCard({
  repository,
  order,
  onRemove,
}: {
  repository: Repository;
  /** The order of the Project's Repositories, which this card is dragged in. */
  order: DragOrder;
  onRemove: () => void;
}) {
  const [editingFlow, setEditingFlow] = useState(false);
  const [editing, setEditing] = useState(false);
  const name = repositoryNameOf(repository);
  const excluded = EXCLUSIONS.filter(({ key }) =>
    repository.excluded.includes(key)
  );
  const nameById = new Map(
    repository.environments.map((environment) => [
      environment.id,
      environment.name,
    ])
  );

  return (
    <li
      {...order.row(repository.id)}
      className="bg-card data-drop-target:border-primary flex flex-col gap-3 rounded-md border p-4 data-dragging:opacity-50"
    >
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            {order.enabled ? (
              <Button
                {...order.handle(repository.id, name)}
                variant="ghost"
                size="icon-xs"
                className="text-muted-foreground -ms-1.5 cursor-grab active:cursor-grabbing"
              >
                <GripVerticalIcon />
              </Button>
            ) : null}
            <span className="font-medium">{name}</span>
            <CategoryBadges repositoryId={repository.id} />
            {repository.verifiedAt ? null : (
              <UnverifiedBadge
                kind="repositories"
                id={repository.id}
                name={name}
              />
            )}
          </div>
          <div className="text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
            {repository.webUrl ? (
              <Button
                variant="link"
                className="text-muted-foreground hover:text-foreground h-auto gap-1 p-0 font-mono text-xs"
                render={
                  <a
                    href={repository.webUrl}
                    target="_blank"
                    rel="noreferrer"
                  />
                }
              >
                {repository.gitlabPath}
                <ExternalLinkIcon
                  className="size-3"
                  aria-label="(opens GitLab)"
                />
              </Button>
            ) : (
              <span className="font-mono text-xs">{repository.gitlabPath}</span>
            )}
            <span className="flex items-center gap-1">
              Coverage from
              <code className="text-foreground font-mono text-xs">
                {repository.coverageBranch}
              </code>
            </span>
          </div>
          {excluded.length > 0 ? (
            <p className="text-muted-foreground text-sm">
              Excluded from{" "}
              <span className="text-foreground">
                {excluded.map(({ label }) => label).join(", ")}
              </span>
            </p>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Button
            variant="outline"
            size="sm"
            aria-label={`Edit ${name}`}
            onClick={() => {
              setEditing(true);
            }}
          >
            <PencilIcon data-icon="inline-start" />
            Edit
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setEditingFlow(true);
            }}
          >
            <GitBranchIcon data-icon="inline-start" />
            {repository.environments.length === 0
              ? "Set up Environments"
              : "Edit Environments"}
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={`Remove ${name}`}
            onClick={onRemove}
          >
            <Trash2Icon />
          </Button>
        </div>
      </div>

      {repository.environments.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          No Environments yet, so teamwise cannot follow this Repository&apos;s
          branches.
        </p>
      ) : (
        <dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-[7.5rem_1fr]">
          <dt className="text-muted-foreground pt-0.5">Environments</dt>
          <dd className="flex flex-wrap gap-1.5">
            {repository.environments.map((environment) => (
              <Badge
                key={environment.id}
                variant={environment.isProduction ? "default" : "secondary"}
                title={`Branch: ${environment.branch}`}
              >
                {environment.name}
                {environment.branch === environment.name ? null : (
                  <span className="font-mono opacity-70">
                    {environment.branch}
                  </span>
                )}
                {environment.isProduction ? (
                  <span className="opacity-70">production</span>
                ) : null}
              </Badge>
            ))}
          </dd>
          <dt className="text-muted-foreground pt-0.5">Deployment Paths</dt>
          <dd className="flex flex-wrap gap-x-4 gap-y-1">
            {repository.deploymentPaths.length === 0 ? (
              <span className="text-muted-foreground">None set up.</span>
            ) : (
              repository.deploymentPaths.map((path) => (
                <span
                  key={path.id}
                  className="flex items-center gap-1 whitespace-nowrap"
                >
                  {nameById.get(path.sourceEnvironmentId)}
                  <ArrowRightIcon
                    aria-label="to"
                    className="text-muted-foreground size-3.5"
                  />
                  {nameById.get(path.targetEnvironmentId)}
                </span>
              ))
            )}
          </dd>
        </dl>
      )}

      <FlowEditorDialog
        open={editingFlow}
        onOpenChange={setEditingFlow}
        repository={repository}
      />
      <RepositoryEditDialog
        open={editing}
        onOpenChange={setEditing}
        repository={repository}
      />
    </li>
  );
}
