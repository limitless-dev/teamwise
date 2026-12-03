import { useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";

import {
  projectInputSchema,
  type ProjectData,
  type ProjectDetail,
  type ProjectInput,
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
  Textarea,
} from "@teamwise/ui";

import { ApiRequestError } from "@/lib/api/client";
import { applyServerError } from "@/lib/form";
import { useSaveProject } from "@/hooks/api/use-projects";
import { FormError, FormField } from "@/components/form-field";

export function ProjectFormDialog({
  open,
  onOpenChange,
  project,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Given: edit this Project. Omitted: create one. */
  project?: Pick<ProjectDetail, "id" | "name" | "description">;
  onSaved?: (project: ProjectDetail) => void;
}) {
  const save = useSaveProject(project?.id);
  const form = useForm<ProjectInput, unknown, ProjectData>({
    resolver: zodResolver(projectInputSchema),
    defaultValues: { name: "", description: "" },
  });
  const { errors } = form.formState;

  useEffect(() => {
    if (!open) return;
    form.reset({
      name: project?.name ?? "",
      description: project?.description ?? "",
    });
  }, [open, project, form]);

  const submit = form.handleSubmit((data) => {
    save.mutate(data, {
      onSuccess: (saved) => {
        onOpenChange(false);
        onSaved?.(saved);
      },
      onError: (error) => {
        if (
          error instanceof ApiRequestError &&
          error.code === "already_exists"
        ) {
          form.setError("name", {
            message: "Another Project already has this name",
          });
          return;
        }
        applyServerError(error, form.setError, ["name", "description"]);
      },
    });
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={(event) => void submit(event)} className="contents">
          <DialogHeader>
            <DialogTitle>
              {project ? "Edit Project" : "New Project"}
            </DialogTitle>
            <DialogDescription>
              A Project is a body of work you lead. Its Jira Sources,
              Repositories and Teams are added next.
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <FieldGroup>
              <FormField
                id="project-name"
                label="Name"
                error={errors.name?.message}
              >
                <Input
                  id="project-name"
                  autoComplete="off"
                  aria-invalid={Boolean(errors.name)}
                  {...form.register("name")}
                />
              </FormField>
              <FormField
                id="project-description"
                label="Description"
                description="Optional. A line to tell Projects apart."
                error={errors.description?.message}
              >
                <Textarea
                  id="project-description"
                  rows={2}
                  aria-invalid={Boolean(errors.description)}
                  {...form.register("description")}
                />
              </FormField>
              <FormError message={errors.root?.message} />
            </FieldGroup>
          </DialogBody>
          <DialogFooter showCloseButton closeLabel="Cancel">
            <Button type="submit" disabled={save.isPending}>
              {project ? "Save changes" : "Create Project"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
