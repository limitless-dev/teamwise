import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { SparklesIcon } from "lucide-react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";

import {
  findingIssueInputSchema,
  type Finding,
  type FindingIssueInput,
  type FindingIssueOptions,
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
  SelectInput,
  Skeleton,
  Textarea,
} from "@teamwise/ui";

import { applyServerError } from "@/lib/form";
import { useAiStatus } from "@/hooks/api/use-ai";
import {
  useCreateFindingIssue,
  useDraftFindingIssue,
  useFindingIssueOptions,
} from "@/hooks/api/use-insights";
import { useTaking } from "@/hooks/api/use-writings";
import { WritingProgress } from "@/components/ai/writing-progress";
import { FormError, FormField } from "@/components/form-field";
import { QueryError } from "@/components/layout/query-error";

/** The kind of issue a piece of debt usually is, when the project has it. */
const preferredType = (types: Array<string>) =>
  types.find((type) => type.toLowerCase() === "task") ?? types[0] ?? "";

/**
 * What will be sent, as fields to edit: the form is the preview. An inner
 * component, so it starts from the draft each time the dialog opens.
 */
function IssueForm({
  options,
  onDone,
}: {
  options: FindingIssueOptions;
  onDone: () => void;
}) {
  const create = useCreateFindingIssue();
  const draft = useDraftFindingIssue(options.key);
  const [wordedBy, setWordedBy] = useState<string | null>(null);
  const ai = useAiStatus();
  const allowed = options.projects.filter((project) => project.mayCreate);
  const first = allowed[0] ?? options.projects[0];
  const form = useForm<FindingIssueInput>({
    resolver: zodResolver(findingIssueInputSchema),
    defaultValues: {
      key: options.key,
      projectKey: first?.key ?? "",
      issueType: preferredType(first?.issueTypes ?? []),
      summary: options.draft.summary,
      description: options.draft.description,
    },
  });
  // Also one asked for before the dialog was closed and written since.
  useTaking(draft.ended, ({ issue }) => {
    if (!issue) return;
    form.setValue("summary", issue.summary, { shouldDirty: true });
    form.setValue("description", issue.description, { shouldDirty: true });
    setWordedBy(issue.model);
  });
  const { errors } = form.formState;
  const projectKey = useWatch({ control: form.control, name: "projectKey" });
  const project = options.projects.find(
    (candidate) => candidate.key === projectKey
  );

  const submit = form.handleSubmit((data) => {
    create.mutate(data, {
      onSuccess: (result) => {
        toast.success(`Created ${result.issueKey}.`);
        onDone();
      },
      onError: (error) => {
        applyServerError(error, form.setError, [
          "projectKey",
          "issueType",
          "summary",
          "description",
        ]);
      },
    });
  });

  return (
    <form onSubmit={(event) => void submit(event)} className="contents">
      <DialogBody>
        <FieldGroup>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              id="finding-issue-project"
              label="Jira project"
              error={
                errors.projectKey?.message ??
                (project && !project.mayCreate
                  ? "Jira says you may not create issues here."
                  : undefined)
              }
            >
              <Controller
                control={form.control}
                name="projectKey"
                render={({ field }) => (
                  <SelectInput
                    id="finding-issue-project"
                    className="w-full"
                    value={field.value}
                    onValueChange={(value) => {
                      field.onChange(value);
                      form.setValue(
                        "issueType",
                        preferredType(
                          options.projects.find(
                            (candidate) => candidate.key === value
                          )?.issueTypes ?? []
                        )
                      );
                    }}
                    options={options.projects.map((candidate) => ({
                      value: candidate.key,
                      label: `${candidate.name} (${candidate.key})`,
                    }))}
                  />
                )}
              />
            </FormField>
            <FormField
              id="finding-issue-type"
              label="Kind of issue"
              error={errors.issueType?.message}
            >
              <Controller
                control={form.control}
                name="issueType"
                render={({ field }) => (
                  <SelectInput
                    id="finding-issue-type"
                    className="w-full"
                    placeholder="Choose…"
                    value={field.value}
                    onValueChange={field.onChange}
                    options={(project?.issueTypes ?? []).map((type) => ({
                      value: type,
                      label: type,
                    }))}
                  />
                )}
              />
            </FormField>
          </div>
          <FormField
            id="finding-issue-summary"
            label="Title"
            error={errors.summary?.message}
          >
            <Input
              id="finding-issue-summary"
              aria-invalid={Boolean(errors.summary)}
              {...form.register("summary")}
            />
          </FormField>
          <FormField
            id="finding-issue-description"
            label="Description"
            description="Written from the figures teamwise worked out. Edit it freely: this is exactly what Jira receives."
            error={errors.description?.message}
          >
            <Textarea
              id="finding-issue-description"
              rows={9}
              aria-invalid={Boolean(errors.description)}
              {...form.register("description")}
            />
          </FormField>
          {ai.data?.configured ? (
            <div className="flex flex-wrap items-center gap-3">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={draft.isWriting}
                onClick={() => {
                  draft.ask();
                }}
              >
                <SparklesIcon data-icon="inline-start" />
                {draft.isWriting ? "Being written…" : "Reword with AI"}
              </Button>
              {draft.isWriting ? null : draft.error ? (
                <span role="alert" className="text-destructive text-xs">
                  {draft.error}
                </span>
              ) : wordedBy ? (
                <span className="text-muted-foreground text-xs">
                  Worded by {wordedBy}. Check it before you send it.
                </span>
              ) : null}
              {draft.isWriting ? (
                <WritingProgress
                  brief
                  plain
                  writing={draft.writing}
                  className="basis-full gap-2"
                />
              ) : null}
            </div>
          ) : null}
          <FormError message={errors.root?.message} />
        </FieldGroup>
      </DialogBody>
      <DialogFooter showCloseButton closeLabel="Cancel">
        <Button
          type="submit"
          disabled={create.isPending || (project ? !project.mayCreate : true)}
        >
          Create in Jira
        </Button>
      </DialogFooter>
    </form>
  );
}

function IssueDialogBody({
  finding,
  onDone,
}: {
  finding: Finding;
  onDone: () => void;
}) {
  const options = useFindingIssueOptions(finding.key);
  return (
    <>
      <DialogHeader>
        <DialogTitle>Create a Jira issue for this Finding</DialogTitle>
        <DialogDescription>
          <span className="font-mono text-xs break-all">{finding.path}</span> is
          tracked by the issue from then on. Nothing is sent until you press
          Create.
        </DialogDescription>
      </DialogHeader>
      {options.isPending ? (
        <DialogBody>
          <Skeleton className="h-64 w-full" />
        </DialogBody>
      ) : options.isError ? (
        <DialogBody>
          <QueryError
            error={options.error}
            onRetry={() => void options.refetch()}
          />
        </DialogBody>
      ) : (
        <IssueForm options={options.data} onDone={onDone} />
      )}
    </>
  );
}

export function TrackFindingDialog({
  finding,
  onOpenChange,
}: {
  /** The Finding an issue is being created for. Null: the dialog is closed. */
  finding: Finding | null;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={finding !== null} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        {finding ? (
          <IssueDialogBody
            finding={finding}
            onDone={() => {
              onOpenChange(false);
            }}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
