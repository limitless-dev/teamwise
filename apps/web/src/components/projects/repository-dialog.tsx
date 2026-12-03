import { useState } from "react";

import { repositoryInputSchema } from "@teamwise/contracts";
import {
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FieldGroup,
  Input,
} from "@teamwise/ui";

import { ApiRequestError, errorMessage } from "@/lib/api/client";
import { useGitlabProjectLookup } from "@/hooks/api/use-lookups";
import { useAddRepository } from "@/hooks/api/use-projects";
import { useDebounced } from "@/hooks/use-debounced";
import { FormError, FormField } from "@/components/form-field";

import { isUnverifiedError } from "./unverified";
import { UnverifiedNotice } from "./unverified-notice";

/** Mounted only while the dialog is open, so every opening starts clean. */
function RepositoryForm({
  projectId,
  existingPaths,
  onDone,
}: {
  projectId: string;
  existingPaths: ReadonlyArray<string>;
  onDone: () => void;
}) {
  const add = useAddRepository(projectId);
  const [path, setPath] = useState("");
  const [problem, setProblem] = useState<string | null>(null);

  const search = useDebounced(path.trim());
  const lookup = useGitlabProjectLookup(search, true);
  const suggestions = (lookup.data ?? []).filter(
    (candidate) =>
      !existingPaths.includes(candidate.pathWithNamespace) &&
      candidate.pathWithNamespace !== path.trim()
  );

  const submit = (allowUnverified: boolean) => {
    const parsed = repositoryInputSchema.safeParse({
      gitlabPath: path,
      allowUnverified,
    });
    if (!parsed.success) {
      setProblem(parsed.error.issues[0]?.message ?? "Check this value");
      return;
    }
    setProblem(null);
    add.mutate(parsed.data, { onSuccess: onDone });
  };

  const duplicate =
    add.error instanceof ApiRequestError && add.error.code === "already_exists";

  return (
    <form
      className="contents"
      onSubmit={(event) => {
        event.preventDefault();
        submit(false);
      }}
    >
      <DialogHeader>
        <DialogTitle>Add a Repository</DialogTitle>
        <DialogDescription>
          A GitLab codebase that belongs to this Project. Its Environments are
          set up after it is added.
        </DialogDescription>
      </DialogHeader>
      <DialogBody>
        <FieldGroup>
          <FormField
            id="repository-path"
            label="GitLab path"
            description={
              lookup.isError
                ? `Type the full path, such as group/repository. GitLab's list is unavailable: ${errorMessage(lookup.error)}`
                : "Type to search the repositories you are a member of, or enter the full path."
            }
            error={problem ?? undefined}
          >
            <Input
              id="repository-path"
              value={path}
              placeholder="group/repository"
              autoComplete="off"
              spellCheck={false}
              className="font-mono text-sm"
              aria-invalid={Boolean(problem)}
              onChange={(event) => {
                setPath(event.target.value);
                setProblem(null);
                if (add.isError) add.reset();
              }}
            />
          </FormField>

          {suggestions.length > 0 ? (
            <ul
              aria-label="Matching repositories"
              className="-mt-3 flex flex-col gap-1"
            >
              {suggestions.slice(0, 6).map((candidate) => (
                <li key={candidate.id}>
                  <Button
                    type="button"
                    variant="ghost"
                    className="h-auto w-full justify-start px-2 py-1.5 font-mono text-xs"
                    onClick={() => {
                      setPath(candidate.pathWithNamespace);
                      setProblem(null);
                    }}
                  >
                    {candidate.pathWithNamespace}
                  </Button>
                </li>
              ))}
            </ul>
          ) : null}

          {isUnverifiedError(add.error) ? (
            <UnverifiedNotice
              error={add.error}
              pending={add.isPending}
              onSaveAnyway={() => {
                submit(true);
              }}
            />
          ) : add.isError ? (
            <FormError
              message={
                duplicate
                  ? "This Project already has that Repository."
                  : errorMessage(add.error)
              }
            />
          ) : null}
        </FieldGroup>
      </DialogBody>
      <DialogFooter showCloseButton closeLabel="Cancel">
        <Button type="submit" disabled={add.isPending || path.trim() === ""}>
          Add Repository
        </Button>
      </DialogFooter>
    </form>
  );
}

export function RepositoryDialog({
  open,
  onOpenChange,
  projectId,
  existingPaths,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  /** Paths this Project already has, so they are not offered again. */
  existingPaths: ReadonlyArray<string>;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <RepositoryForm
          projectId={projectId}
          existingPaths={existingPaths}
          onDone={() => {
            onOpenChange(false);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
