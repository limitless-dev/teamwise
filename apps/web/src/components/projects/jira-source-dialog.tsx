import { useState } from "react";

import {
  jiraSourceInputSchema,
  type JiraSourceKind,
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
  Tabs,
  TabsList,
  TabsTrigger,
} from "@teamwise/ui";

import { ApiRequestError, errorMessage } from "@/lib/api/client";
import {
  useJiraBoardLookup,
  useJiraProjectLookup,
} from "@/hooks/api/use-lookups";
import { useAddJiraSource } from "@/hooks/api/use-projects";
import { FormError, FormField } from "@/components/form-field";

import { isUnverifiedError } from "./unverified";
import { UnverifiedNotice } from "./unverified-notice";

const COPY = {
  PROJECT: {
    label: "Jira project",
    placeholder: "e.g. ATLAS",
    help: "The project key: the letters before the dash in an issue such as ATLAS-142.",
  },
  BOARD: {
    label: "Jira board",
    placeholder: "e.g. 12",
    help: "The board ID: the number after rapidView= in the board's address.",
  },
} as const;

/**
 * The form itself. It is mounted only while the dialog is open, so every
 * opening starts from a clean state.
 */
function JiraSourceForm({
  projectId,
  onDone,
}: {
  projectId: string;
  onDone: () => void;
}) {
  const add = useAddJiraSource(projectId);
  const [kind, setKind] = useState<JiraSourceKind>("PROJECT");
  const [externalId, setExternalId] = useState("");
  const [typing, setTyping] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const projects = useJiraProjectLookup(kind === "PROJECT");
  const boards = useJiraBoardLookup(kind === "BOARD");
  const lookup = kind === "PROJECT" ? projects : boards;
  const options =
    kind === "PROJECT"
      ? (projects.data ?? []).map((project) => ({
          value: project.key,
          label: `${project.key}: ${project.name}`,
        }))
      : (boards.data ?? []).map((board) => ({
          value: String(board.id),
          label: `${board.name} (${board.type}, ID ${board.id})`,
        }));
  // Pick from Jira's list when there is one; otherwise type the identifier.
  const canPick = options.length > 0 && !typing;

  const submit = (allowUnverified: boolean) => {
    const parsed = jiraSourceInputSchema.safeParse({
      kind,
      externalId,
      allowUnverified,
    });
    if (!parsed.success) {
      setProblem(parsed.error.issues[0]?.message ?? "Check this value");
      return;
    }
    setProblem(null);
    add.mutate(parsed.data, { onSuccess: onDone });
  };

  const copy = COPY[kind];
  const fieldId = "jira-source-id";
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
        <DialogTitle>Add a Jira Source</DialogTitle>
        <DialogDescription>
          Where this Project&apos;s issues and sprints live in Jira.
        </DialogDescription>
      </DialogHeader>
      <DialogBody>
        <FieldGroup>
          <Tabs
            value={kind}
            onValueChange={(value) => {
              setKind(value as JiraSourceKind);
              setExternalId("");
              setTyping(false);
              setProblem(null);
              add.reset();
            }}
          >
            <TabsList className="w-full">
              <TabsTrigger value="PROJECT">Project key</TabsTrigger>
              <TabsTrigger value="BOARD">Board</TabsTrigger>
            </TabsList>
          </Tabs>

          <FormField
            id={fieldId}
            label={copy.label}
            description={
              canPick ? (
                <Button
                  type="button"
                  variant="link"
                  className="h-auto p-0 text-sm"
                  onClick={() => {
                    setTyping(true);
                    setExternalId("");
                  }}
                >
                  Not in the list? Type it instead.
                </Button>
              ) : lookup.isError ? (
                `${copy.help} Jira's list is unavailable: ${errorMessage(lookup.error)}`
              ) : (
                copy.help
              )
            }
            error={problem ?? undefined}
          >
            {canPick ? (
              <SelectInput
                id={fieldId}
                className="w-full"
                placeholder="Choose…"
                value={externalId}
                aria-invalid={Boolean(problem)}
                onValueChange={(value) => {
                  setExternalId(value);
                  setProblem(null);
                }}
                options={options}
              />
            ) : (
              <Input
                id={fieldId}
                value={externalId}
                placeholder={
                  lookup.isFetching ? "Loading Jira's list…" : copy.placeholder
                }
                autoComplete="off"
                spellCheck={false}
                inputMode={kind === "BOARD" ? "numeric" : "text"}
                aria-invalid={Boolean(problem)}
                onChange={(event) => {
                  setExternalId(event.target.value);
                  setProblem(null);
                }}
              />
            )}
          </FormField>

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
                  ? "This Project already has that Jira Source."
                  : errorMessage(add.error)
              }
            />
          ) : null}
        </FieldGroup>
      </DialogBody>
      <DialogFooter showCloseButton closeLabel="Cancel">
        <Button
          type="submit"
          disabled={add.isPending || externalId.trim() === ""}
        >
          Add Jira Source
        </Button>
      </DialogFooter>
    </form>
  );
}

export function JiraSourceDialog({
  open,
  onOpenChange,
  projectId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <JiraSourceForm
          projectId={projectId}
          onDone={() => {
            onOpenChange(false);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
