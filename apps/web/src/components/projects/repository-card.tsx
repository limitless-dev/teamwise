import { useState } from "react";
import {
  ArrowRightIcon,
  ExternalLinkIcon,
  GitBranchIcon,
  PencilIcon,
  Trash2Icon,
} from "lucide-react";

import type { Repository } from "@teamwise/contracts";
import { Badge, Button } from "@teamwise/ui";

import { CoverageBranchDialog } from "./coverage-branch-dialog";
import { FlowEditorDialog } from "./flow-editor-dialog";

export function UnverifiedBadge({ system }: { system: "Jira" | "GitLab" }) {
  return (
    <Badge
      variant="warning"
      title={`${system} has not confirmed this exists. Run the connection check.`}
    >
      Not confirmed
    </Badge>
  );
}

export function RepositoryCard({
  repository,
  onRemove,
}: {
  repository: Repository;
  onRemove: () => void;
}) {
  const [editingFlow, setEditingFlow] = useState(false);
  const [editingCoverage, setEditingCoverage] = useState(false);
  const nameById = new Map(
    repository.environments.map((environment) => [
      environment.id,
      environment.name,
    ])
  );

  return (
    <li className="flex flex-col gap-3 rounded-md border p-4">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium">{repository.name}</span>
            {repository.verifiedAt ? null : <UnverifiedBadge system="GitLab" />}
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
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label={`Change the coverage branch of ${repository.name}`}
                onClick={() => {
                  setEditingCoverage(true);
                }}
              >
                <PencilIcon />
              </Button>
            </span>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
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
            aria-label={`Remove ${repository.name}`}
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
          <dt className="text-muted-foreground pt-0.5">Promotion Paths</dt>
          <dd className="flex flex-wrap gap-x-4 gap-y-1">
            {repository.promotionPaths.length === 0 ? (
              <span className="text-muted-foreground">None set up.</span>
            ) : (
              repository.promotionPaths.map((path) => (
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
      <CoverageBranchDialog
        open={editingCoverage}
        onOpenChange={setEditingCoverage}
        repository={repository}
      />
    </li>
  );
}
