import { useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";

import {
  repositoryUpdateSchema,
  type Repository,
  type RepositoryUpdate,
} from "@teamwise/contracts";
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

import { applyServerError } from "@/lib/form";
import { useUpdateRepository } from "@/hooks/api/use-projects";
import { FormError, FormField } from "@/components/form-field";

export function CoverageBranchDialog({
  open,
  onOpenChange,
  repository,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  repository: Repository;
}) {
  const save = useUpdateRepository(repository.id);
  const form = useForm<RepositoryUpdate>({
    resolver: zodResolver(repositoryUpdateSchema),
    defaultValues: { coverageBranch: repository.coverageBranch },
  });
  const { errors } = form.formState;

  useEffect(() => {
    if (open) form.reset({ coverageBranch: repository.coverageBranch });
  }, [open, repository.coverageBranch, form]);

  const submit = form.handleSubmit((data) => {
    save.mutate(data, {
      onSuccess: () => {
        onOpenChange(false);
      },
      onError: (error) => {
        applyServerError(error, form.setError, ["coverageBranch"]);
      },
    });
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={(event) => void submit(event)} className="contents">
          <DialogHeader>
            <DialogTitle>Coverage branch of {repository.name}</DialogTitle>
            <DialogDescription>
              The branch whose pipelines carry this Repository&apos;s test
              coverage figure.
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <FieldGroup>
              <FormField
                id="coverage-branch"
                label="Branch"
                error={errors.coverageBranch?.message}
              >
                <Input
                  id="coverage-branch"
                  className="font-mono text-sm"
                  autoComplete="off"
                  spellCheck={false}
                  aria-invalid={Boolean(errors.coverageBranch)}
                  {...form.register("coverageBranch")}
                />
              </FormField>
              <FormError message={errors.root?.message} />
            </FieldGroup>
          </DialogBody>
          <DialogFooter showCloseButton closeLabel="Cancel">
            <Button type="submit" disabled={save.isPending}>
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
