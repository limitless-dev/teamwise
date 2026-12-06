import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { FoldersIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { toast } from "sonner";

import {
  areasInputSchema,
  type Area,
  type RepositoryAreas,
  type RepositoryDebt,
} from "@teamwise/contracts";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  Input,
  Skeleton,
} from "@teamwise/ui";

import { errorMessage } from "@/lib/api/client";
import {
  debtQueryOptions,
  useAreas,
  useDebt,
  useSaveAreas,
} from "@/hooks/api/use-insights";
import { ProjectHeading } from "@/components/dashboard/markers";
import { FormError } from "@/components/form-field";
import { Page } from "@/components/layout/page";
import { QueryError } from "@/components/layout/query-error";

type Draft = { id: number; name: string; paths: string };

let nextId = 0;
const toDraft = (area: Area): Draft => ({
  id: nextId++,
  name: area.name,
  paths: area.paths.join(", "),
});

/**
 * An inner component, so the rows start from what is stored each time the
 * stored Areas change.
 */
function AreasForm({
  repository,
  stored,
}: {
  repository: RepositoryDebt;
  stored: RepositoryAreas;
}) {
  const save = useSaveAreas(repository.repositoryId);
  const [drafts, setDrafts] = useState(() => stored.areas.map(toDraft));
  const [problem, setProblem] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const listId = `folders-${repository.repositoryId}`;

  const change = (id: number, fields: Partial<Draft>) => {
    setDirty(true);
    setDrafts((current) =>
      current.map((draft) =>
        draft.id === id ? { ...draft, ...fields } : draft
      )
    );
  };
  const send = (areas: Array<Area>, done: string) => {
    save.mutate(
      { areas },
      {
        onSuccess: () => toast.success(done),
        onError: (error) => {
          setProblem(errorMessage(error));
        },
      }
    );
  };
  const submit = () => {
    const parsed = areasInputSchema.safeParse({
      areas: drafts.map((draft) => ({
        name: draft.name,
        paths: draft.paths
          .split(",")
          .map((path) => path.trim())
          .filter(Boolean),
      })),
    });
    if (!parsed.success) {
      setProblem(parsed.error.issues[0]?.message ?? "Check the Areas.");
      return;
    }
    setProblem(null);
    send(parsed.data.areas, `Areas of ${repository.name} saved.`);
  };

  return (
    <form
      noValidate
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <datalist id={listId}>
        {stored.folders.map((folder) => (
          <option key={folder} value={folder} />
        ))}
      </datalist>
      {drafts.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          No Areas. Saving this goes back to what teamwise proposes.
        </p>
      ) : (
        <div className="grid grid-cols-[minmax(8rem,14rem)_1fr_auto] items-center gap-x-3 gap-y-2">
          <span className="text-muted-foreground text-xs font-medium">
            Name
          </span>
          <span className="text-muted-foreground col-span-2 text-xs font-medium">
            Paths, separated by commas
          </span>
          {drafts.map((draft, index) => (
            <div key={draft.id} className="contents">
              <Input
                aria-label={`Name of Area ${index + 1}`}
                value={draft.name}
                onChange={(event) => {
                  change(draft.id, { name: event.target.value });
                }}
              />
              <Input
                aria-label={`Paths of Area ${index + 1}`}
                className="font-mono text-sm"
                spellCheck={false}
                autoComplete="off"
                list={listId}
                value={draft.paths}
                onChange={(event) => {
                  change(draft.id, { paths: event.target.value });
                }}
              />
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={`Remove Area ${draft.name || index + 1}`}
                onClick={() => {
                  setDirty(true);
                  setDrafts((current) =>
                    current.filter((other) => other.id !== draft.id)
                  );
                }}
              >
                <Trash2Icon />
              </Button>
            </div>
          ))}
        </div>
      )}
      <FormError message={problem ?? undefined} />
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => {
            setDirty(true);
            setDrafts((current) => [
              ...current,
              { id: nextId++, name: "", paths: "" },
            ]);
          }}
        >
          <PlusIcon data-icon="inline-start" />
          Add an Area
        </Button>
        <Button
          type="submit"
          size="sm"
          disabled={save.isPending || (!dirty && !stored.proposed)}
        >
          {stored.proposed && !dirty ? "Keep these as my Areas" : "Save"}
        </Button>
        {!stored.proposed ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="ms-auto"
            disabled={save.isPending}
            onClick={() => {
              send([], `${repository.name} is back to the proposed Areas.`);
            }}
          >
            Back to the proposal
          </Button>
        ) : null}
      </div>
    </form>
  );
}

function RepositoryAreasCard({ repository }: { repository: RepositoryDebt }) {
  const areas = useAreas(repository.repositoryId);
  return (
    <Card className="gap-4">
      <CardHeader>
        <CardTitle>
          <h3>{repository.name}</h3>
        </CardTitle>
        <CardDescription>
          {areas.data?.proposed
            ? "Proposed from the folders. Rename, merge or split them, then save to make them yours."
            : "Your Areas. A file belongs to the Area with the closest path above it."}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {areas.isPending ? (
          <Skeleton className="h-32 w-full" />
        ) : areas.isError ? (
          <QueryError
            error={areas.error}
            onRetry={() => void areas.refetch()}
          />
        ) : (
          <AreasForm
            // What is stored changed: start the rows from it again.
            key={JSON.stringify(areas.data.areas)}
            repository={repository}
            stored={areas.data}
          />
        )}
      </CardContent>
    </Card>
  );
}

function AreasPage() {
  const debt = useDebt();
  const projects = debt.data?.projects ?? [];

  return (
    <Page
      title="Areas"
      description="The parts of each Repository as you think of them: payments, checkout, reporting. The Insights speak of Areas rather than of forty files."
    >
      {debt.isError ? (
        <QueryError error={debt.error} onRetry={() => void debt.refetch()} />
      ) : debt.isPending ? (
        <Skeleton className="h-96 w-full" />
      ) : projects.length === 0 ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <FoldersIcon />
            </EmptyMedia>
            <EmptyTitle>No Repositories yet</EmptyTitle>
            <EmptyDescription>
              Add a Repository under{" "}
              <Link
                to="/settings/projects"
                className="text-foreground underline underline-offset-4"
              >
                Projects
              </Link>{" "}
              and its Areas can be named here.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        projects.map((project) => (
          <section key={project.projectId} className="flex flex-col gap-3">
            <ProjectHeading name={project.projectName} />
            {project.repositories.map((repository) => (
              <RepositoryAreasCard
                key={repository.repositoryId}
                repository={repository}
              />
            ))}
          </section>
        ))
      )}
    </Page>
  );
}

export const Route = createFileRoute("/settings/areas")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(debtQueryOptions()),
  component: AreasPage,
});
