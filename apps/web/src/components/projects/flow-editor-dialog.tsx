import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  ArrowDownIcon,
  ArrowRightIcon,
  ArrowUpIcon,
  PlusIcon,
  Trash2Icon,
} from "lucide-react";
import { Controller, useFieldArray, useForm, useWatch } from "react-hook-form";

import {
  repositoryFlowInputSchema,
  repositoryNameOf,
  STANDARD_FLOW,
  type Repository,
  type RepositoryFlowData,
  type RepositoryFlowInput,
} from "@teamwise/contracts";
import {
  Button,
  Checkbox,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  SelectInput,
} from "@teamwise/ui";

import { applyServerError } from "@/lib/form";
import { useGitlabBranchLookup } from "@/hooks/api/use-lookups";
import { useReplaceFlow } from "@/hooks/api/use-projects";
import { FormError } from "@/components/form-field";

/** The Repository's saved flow in the shape the form edits: paths by name. */
function toFormValues(repository: Repository): RepositoryFlowInput {
  const nameById = new Map(
    repository.environments.map((environment) => [
      environment.id,
      environment.name,
    ])
  );
  return {
    environments: repository.environments.map(
      ({ name, branch, isProduction }) => ({
        name,
        branch,
        isProduction,
      })
    ),
    deploymentPaths: repository.deploymentPaths.map((path) => ({
      source: nameById.get(path.sourceEnvironmentId) ?? "",
      target: nameById.get(path.targetEnvironmentId) ?? "",
    })),
  };
}

const SectionTitle = ({ title, help }: { title: string; help: string }) => (
  <div className="space-y-0.5">
    <h3 className="text-sm font-medium">{title}</h3>
    <p className="text-muted-foreground text-sm text-pretty">{help}</p>
  </div>
);

const RowError = ({ message }: { message?: string }) =>
  message ? (
    <p role="alert" className="text-destructive col-span-full text-sm">
      {message}
    </p>
  ) : null;

/** Mounted only while the dialog is open, so it always starts from what is saved. */
function FlowForm({
  repository,
  onDone,
}: {
  repository: Repository;
  onDone: () => void;
}) {
  const save = useReplaceFlow(repository.id);
  const branches = useGitlabBranchLookup(
    repository.gitlabProjectId ?? repository.gitlabPath
  );

  const form = useForm<RepositoryFlowInput, unknown, RepositoryFlowData>({
    resolver: zodResolver(repositoryFlowInputSchema),
    defaultValues: toFormValues(repository),
  });
  const { control, register, formState } = form;
  const { errors } = formState;
  const environments = useFieldArray({ control, name: "environments" });
  const paths = useFieldArray({ control, name: "deploymentPaths" });
  const watched = useWatch({ control, name: "environments" });
  const names = watched
    .map((environment) => environment.name.trim())
    .filter(Boolean);

  // Paths refer to Environments by name, so a rename or a removal above has
  // to carry through to the paths below. This remembers each row's last
  // committed name (by row ID) to know what a rename replaced.
  const [committedNames, setCommittedNames] = useState<Record<string, string>>(
    {}
  );

  const renameInPaths = (rowId: string, initialName: string, index: number) => {
    const previous = committedNames[rowId] ?? initialName;
    const next = form.getValues(`environments.${index}.name`).trim();
    if (!next || next === previous) return;
    setCommittedNames((current) => ({ ...current, [rowId]: next }));
    if (!previous) return;
    form.getValues("deploymentPaths").forEach((path, pathIndex) => {
      if (path.source === previous) {
        form.setValue(`deploymentPaths.${pathIndex}.source`, next);
      }
      if (path.target === previous) {
        form.setValue(`deploymentPaths.${pathIndex}.target`, next);
      }
    });
  };

  /** Removing an Environment removes the paths that started or ended there. */
  const removeEnvironment = (index: number) => {
    const name = form.getValues(`environments.${index}.name`).trim();
    const orphaned = form
      .getValues("deploymentPaths")
      .flatMap((path, pathIndex) =>
        path.source === name || path.target === name ? [pathIndex] : []
      );
    if (name && orphaned.length > 0) paths.remove(orphaned);
    environments.remove(index);
  };

  const submit = form.handleSubmit((data) => {
    save.mutate(data, {
      onSuccess: onDone,
      onError: (error) => {
        applyServerError(error, form.setError, [
          "environments",
          "deploymentPaths",
        ]);
      },
    });
  });

  /** Production is a single choice: ticking one unticks the others. */
  const setProduction = (index: number, checked: boolean) => {
    watched.forEach((_, row) => {
      form.setValue(
        `environments.${row}.isProduction`,
        checked && row === index,
        {
          shouldDirty: true,
        }
      );
    });
  };

  const datalistId = `branches-${repository.id}`;
  const environmentsError =
    errors.environments?.root?.message ?? errors.environments?.message;

  return (
    <form onSubmit={(event) => void submit(event)} className="contents">
      <DialogHeader>
        <DialogTitle>
          Environments of {repositoryNameOf(repository)}
        </DialogTitle>
        <DialogDescription>
          Each Environment is one long-lived branch. Deployment Paths say which
          way changes are expected to move between them.
        </DialogDescription>
      </DialogHeader>

      <DialogBody className="flex flex-col gap-8 data-overflowing:py-4">
        <section className="flex flex-col gap-3">
          <div className="flex items-start justify-between gap-4">
            <SectionTitle
              title="Environments"
              help="In the order changes reach them. Tick the one that is production: its tags count as Releases."
            />
            {environments.fields.length === 0 ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  form.reset(STANDARD_FLOW, { keepDefaultValues: true });
                }}
              >
                Use the standard flow
              </Button>
            ) : null}
          </div>

          {environments.fields.length === 0 ? (
            <p className="text-muted-foreground rounded-md border border-dashed p-4 text-sm">
              No Environments yet. The standard flow is develop, test, poc,
              stage, master and preprod; you can adjust it afterwards.
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {environments.fields.map((field, index) => {
                const rowErrors = errors.environments?.[index];
                const productionId = `${field.id}-production`;
                return (
                  <li
                    key={field.id}
                    className="grid grid-cols-[1fr_1fr_auto_auto] items-center gap-2"
                  >
                    <Input
                      aria-label={`Environment ${index + 1} name`}
                      placeholder="Name"
                      autoComplete="off"
                      aria-invalid={Boolean(rowErrors?.name)}
                      {...register(`environments.${index}.name`, {
                        onBlur: () => {
                          renameInPaths(field.id, field.name, index);
                        },
                      })}
                    />
                    <Input
                      aria-label={`Environment ${index + 1} branch`}
                      placeholder="Branch"
                      autoComplete="off"
                      spellCheck={false}
                      list={datalistId}
                      className="font-mono text-sm"
                      aria-invalid={Boolean(rowErrors?.branch)}
                      {...register(`environments.${index}.branch`)}
                    />
                    <div className="flex items-center gap-1.5 px-1">
                      <Checkbox
                        id={productionId}
                        checked={watched[index]?.isProduction ?? false}
                        onCheckedChange={(checked) => {
                          setProduction(index, checked);
                        }}
                      />
                      <Label htmlFor={productionId} className="font-normal">
                        Production
                      </Label>
                    </div>
                    <div className="flex">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Move Environment ${index + 1} up`}
                        disabled={index === 0}
                        onClick={() => {
                          environments.move(index, index - 1);
                        }}
                      >
                        <ArrowUpIcon />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Move Environment ${index + 1} down`}
                        disabled={index === environments.fields.length - 1}
                        onClick={() => {
                          environments.move(index, index + 1);
                        }}
                      >
                        <ArrowDownIcon />
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Remove Environment ${index + 1}`}
                        onClick={() => {
                          removeEnvironment(index);
                        }}
                      >
                        <Trash2Icon />
                      </Button>
                    </div>
                    <RowError
                      message={
                        rowErrors?.name?.message ?? rowErrors?.branch?.message
                      }
                    />
                  </li>
                );
              })}
            </ul>
          )}
          <FormError message={environmentsError} />
          <datalist id={datalistId}>
            {(branches.data ?? []).map((branch) => (
              <option key={branch.name} value={branch.name} />
            ))}
          </datalist>
          <div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                environments.append({
                  name: "",
                  branch: "",
                  isProduction: false,
                });
              }}
            >
              <PlusIcon data-icon="inline-start" />
              Add an Environment
            </Button>
          </div>
        </section>

        <section className="flex flex-col gap-3">
          <SectionTitle
            title="Deployment Paths"
            help="A path from A to B means changes on A are expected to be merged into B. Add both directions where hotfixes travel back."
          />
          {paths.fields.length === 0 ? (
            <p className="text-muted-foreground rounded-md border border-dashed p-4 text-sm">
              No Deployment Paths yet. Without them teamwise cannot show what is
              waiting between Environments.
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {paths.fields.map((field, index) => {
                const rowErrors = errors.deploymentPaths?.[index];
                return (
                  <li
                    key={field.id}
                    className="grid grid-cols-[1fr_auto_1fr_auto] items-center gap-2"
                  >
                    <Controller
                      control={control}
                      name={`deploymentPaths.${index}.source`}
                      render={({ field }) => (
                        <SelectInput
                          ref={field.ref}
                          className="w-full"
                          aria-label={`Path ${index + 1} from`}
                          aria-invalid={Boolean(rowErrors?.source)}
                          placeholder="From…"
                          value={field.value}
                          onValueChange={field.onChange}
                          onBlur={field.onBlur}
                          options={names.map((name) => ({
                            value: name,
                            label: name,
                          }))}
                        />
                      )}
                    />
                    <ArrowRightIcon
                      aria-hidden
                      className="text-muted-foreground size-4"
                    />
                    <Controller
                      control={control}
                      name={`deploymentPaths.${index}.target`}
                      render={({ field }) => (
                        <SelectInput
                          ref={field.ref}
                          className="w-full"
                          aria-label={`Path ${index + 1} to`}
                          aria-invalid={Boolean(rowErrors?.target)}
                          placeholder="To…"
                          value={field.value}
                          onValueChange={field.onChange}
                          onBlur={field.onBlur}
                          options={names.map((name) => ({
                            value: name,
                            label: name,
                          }))}
                        />
                      )}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Remove path ${index + 1}`}
                      onClick={() => {
                        paths.remove(index);
                      }}
                    >
                      <Trash2Icon />
                    </Button>
                    <RowError
                      message={
                        rowErrors?.source?.message ?? rowErrors?.target?.message
                      }
                    />
                  </li>
                );
              })}
            </ul>
          )}
          <div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={names.length < 2}
              onClick={() => {
                paths.append({ source: "", target: "" });
              }}
            >
              <PlusIcon data-icon="inline-start" />
              Add a Deployment Path
            </Button>
          </div>
        </section>

        <FormError message={errors.root?.message} />
      </DialogBody>

      <DialogFooter showCloseButton closeLabel="Cancel">
        <Button type="submit" disabled={save.isPending}>
          Save Environments
        </Button>
      </DialogFooter>
    </form>
  );
}

export function FlowEditorDialog({
  open,
  onOpenChange,
  repository,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  repository: Repository;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <FlowForm
          repository={repository}
          onDone={() => {
            onOpenChange(false);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
