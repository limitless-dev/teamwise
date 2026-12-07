import { useState } from "react";
import { toast } from "sonner";

import {
  JIRA_BULK_LIMIT,
  type AssigneeChoice,
  type JiraBulkChange,
  type SprintIssue,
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
  Label,
  SelectInput,
  Skeleton,
  Textarea,
} from "@teamwise/ui";

import { errorMessage } from "@/lib/api/client";
import { plural } from "@/lib/format";
import { useBulkIssueOptions, useBulkIssues } from "@/hooks/api/use-actions";
import { useIdentity } from "@/hooks/api/use-app-info";
import { useMembers } from "@/hooks/api/use-members";
import { FormError, FormField } from "@/components/form-field";
import { QueryError } from "@/components/layout/query-error";
import type {
  IssueFamily,
  MoveTarget,
} from "@/components/sprints/sprint-helpers";

import { AssignIssuesForm } from "./assign-issues";
import { Lines, Results, SendPreview, type Line } from "./parts";

/** A change the lead can make to every chosen issue at once. */
export type BulkAction = "assign" | "assign_qa" | "status" | "move" | "comment";

/** Assigning has a form of its own: a story's Sub-tasks go with it. */
type OneChange = Exclude<BulkAction, "assign">;

const TITLES: Record<OneChange, string> = {
  assign_qa: "Set the QA of",
  status: "Change the status of",
  move: "Move",
  comment: "Comment on",
};
const CONFIRM: Record<OneChange, string> = {
  assign_qa: "Set QA",
  status: "Change status",
  move: "Move",
  comment: "Post comments",
};

const ME = "me";
const NOBODY = "nobody";

/** The form inside the dialog: mounted fresh each time the dialog opens. */
function BulkIssueForm({
  action,
  families,
  moveTargets,
  qaField,
  onDone,
}: {
  action: OneChange;
  /** The chosen issues, each with the Sub-tasks under it. */
  families: Array<IssueFamily>;
  moveTargets: Array<MoveTarget>;
  qaField: string | null;
  /** `changed`: something was sent, so the choice is no longer current. */
  onDone: (changed: boolean) => void;
}) {
  const members = useMembers();
  const identity = useIdentity();
  const send = useBulkIssues();

  const [previewing, setPreviewing] = useState(false);
  const [who, setWho] = useState("");
  const [toStatus, setToStatus] = useState("");
  const [destination, setDestination] = useState("");
  const [body, setBody] = useState("");
  const [mention, setMention] = useState(false);

  const chosen = families.map((family) => family.issue);
  // What the change is sent for, which is not always what was ticked.
  const targets: Array<SprintIssue> =
    action === "move"
      ? // A Sub-task is wherever its parent is.
        chosen.filter((issue) => issue.parentKey === null)
      : chosen;
  const keys = targets.map((issue) => issue.key);

  const options = useBulkIssueOptions(keys, action === "status");

  const me = identity.data?.jira.status === "ok" ? identity.data.jira : null;
  const assignable = (members.data ?? []).filter(
    (member) => member.jiraUsername
  );
  const member = assignable.find((candidate) => candidate.id === who);
  const person: { choice: AssigneeChoice; name: string } | null =
    who === ME && me
      ? { choice: { who: "me" }, name: me.displayName }
      : who === NOBODY
        ? { choice: { who: "nobody" }, name: "nobody" }
        : member
          ? {
              choice: { who: "member", memberId: member.id },
              name: member.displayName,
            }
          : null;
  const target = moveTargets.find(
    (candidate) => String(candidate.sprintId) === destination
  );

  // Each issue has its own way to a status, and some have none from where
  // they are.
  const current = new Map(
    (options.data ?? []).map((issue) => [issue.key, issue])
  );
  const reachable = (key: string) =>
    current.get(key)?.transitions.some((t) => t.toStatus === toStatus) ?? false;
  const statuses = [
    ...new Set(
      (options.data ?? []).flatMap((issue) =>
        issue.transitions.map((transition) => transition.toStatus)
      )
    ),
  ]
    .map((status) => ({
      status,
      count: (options.data ?? []).filter((issue) =>
        issue.transitions.some((t) => t.toStatus === status)
      ).length,
    }))
    .sort((a, b) => b.count - a.count || a.status.localeCompare(b.status));

  const sent = action === "status" ? keys.filter(reachable) : keys;
  const change: JiraBulkChange | null =
    action === "assign_qa" && person
      ? { type: "assign_qa", to: person.choice }
      : action === "status" && toStatus
        ? { type: "transition", toStatus }
        : action === "move" && target
          ? {
              type: "move",
              sprintId: target.sprintId,
              sprintName: target.sprintId === null ? null : target.name,
            }
          : action === "comment" && body.trim()
            ? { type: "comment", body, mentionAssignee: mention }
            : null;

  const tooMany = targets.length > JIRA_BULK_LIMIT;
  const ready = change !== null && sent.length > 0 && !tooMany;
  const results = send.data;
  const failures = results?.filter((result) => !result.succeeded) ?? [];

  const submit = () => {
    if (!change) return;
    send.mutate(
      { issueKeys: sent, change },
      {
        onSuccess: (outcome) => {
          const done = outcome.filter((result) => result.succeeded).length;
          if (done === outcome.length) {
            toast.success(`${plural(done, "issue")} changed`);
            onDone(true);
          }
          // Otherwise the dialog stays, showing which ones were refused.
        },
      }
    );
  };

  const lines: Array<Line> = targets.map((issue) => ({
    key: issue.key,
    summary: issue.summary,
    change:
      action === "status"
        ? `${current.get(issue.key)?.status ?? issue.status} → ${toStatus}`
        : action === "move"
          ? `→ ${target?.name}`
          : action === "comment"
            ? mention && issue.assignee
              ? `Mentions ${issue.assignee.displayName}`
              : "No mention"
            : `${issue.qa?.displayName ?? "nobody"} → ${person?.name}`,
    skipped:
      action === "status" && !reachable(issue.key)
        ? `Left as it is: Jira offers you no change to ${toStatus} from ${current.get(issue.key)?.status ?? issue.status}.`
        : undefined,
  }));

  const qaName = qaField ?? "QA";

  const noun = plural(targets.length, "issue");

  return (
    <>
      <DialogHeader>
        <DialogTitle>
          {TITLES[action]} {noun}
        </DialogTitle>
        <DialogDescription>
          {action === "move" && targets.length < chosen.length
            ? `${plural(chosen.length - targets.length, "Sub-task")} left out: a Sub-task goes where its parent goes.`
            : targets.map((issue) => issue.key).join(", ")}
        </DialogDescription>
      </DialogHeader>
      <DialogBody>
        {results && failures.length > 0 ? (
          <Results results={results} />
        ) : action === "status" && options.isError ? (
          <QueryError
            error={options.error}
            title="Jira could not be asked about these issues"
            onRetry={() => void options.refetch()}
          />
        ) : action === "status" && !options.data ? (
          <Skeleton className="h-24 w-full" />
        ) : previewing ? (
          <div className="space-y-3">
            <SendPreview
              heading={
                action === "comment"
                  ? `This comment will be posted on ${plural(sent.length, "issue")}`
                  : `${plural(sent.length, "issue")} will change in Jira`
              }
              sender={me?.displayName ?? null}
            >
              {action === "comment" ? body : null}
            </SendPreview>
            <Lines lines={lines} />
            <FormError
              message={send.error ? errorMessage(send.error) : undefined}
            />
          </div>
        ) : (
          <div className="space-y-4">
            {action === "assign_qa" ? (
              <FormField
                id="bulk-person"
                label={`${qaName} of each issue`}
                description={`Sets Jira's "${qaName}" field. The assignee stays as it is.`}
              >
                <SelectInput
                  id="bulk-person"
                  className="w-full"
                  placeholder="Choose…"
                  value={who}
                  onValueChange={setWho}
                  options={[
                    ...(me
                      ? [{ value: ME, label: `Me (${me.displayName})` }]
                      : []),
                    ...assignable.map((candidate) => ({
                      value: candidate.id,
                      label: candidate.displayName,
                    })),
                    { value: NOBODY, label: "Nobody (clear it)" },
                  ]}
                />
              </FormField>
            ) : action === "status" ? (
              statuses.length === 0 ? (
                <p className="text-muted-foreground text-sm">
                  Jira offers you no status change for these issues right now.
                </p>
              ) : (
                <FormField
                  id="bulk-status"
                  label="New status"
                  description="Each issue takes its own way there. One that has none from where it is now is left as it is."
                >
                  <SelectInput
                    id="bulk-status"
                    className="w-full"
                    placeholder="Choose…"
                    value={toStatus}
                    onValueChange={setToStatus}
                    options={statuses.map(({ status, count }) => ({
                      value: status,
                      label:
                        count === targets.length
                          ? status
                          : `${status} (${count} of ${targets.length} can)`,
                    }))}
                  />
                </FormField>
              )
            ) : action === "move" ? (
              <FormField
                id="bulk-destination"
                label="Move to"
                description="A story takes its Sub-tasks along."
              >
                <SelectInput
                  id="bulk-destination"
                  className="w-full"
                  placeholder="Choose…"
                  value={destination}
                  onValueChange={setDestination}
                  options={moveTargets.map((candidate) => ({
                    value: String(candidate.sprintId),
                    label: candidate.name,
                  }))}
                />
              </FormField>
            ) : (
              <>
                <FormField
                  id="bulk-comment"
                  label="Comment"
                  description="The same comment goes on every issue."
                >
                  <Textarea
                    id="bulk-comment"
                    rows={5}
                    value={body}
                    autoFocus
                    onChange={(event) => {
                      setBody(event.target.value);
                    }}
                  />
                </FormField>
                <Label className="flex items-center gap-2 font-normal">
                  <Checkbox
                    size="sm"
                    checked={mention}
                    onCheckedChange={(checked) => {
                      setMention(checked);
                    }}
                  />
                  Start each one by mentioning the assignee of that issue
                </Label>
              </>
            )}
            {targets.length === 0 ? (
              <p className="text-muted-foreground text-sm">
                Nothing here can take this change.
              </p>
            ) : tooMany ? (
              <p role="alert" className="text-destructive text-sm">
                {targets.length} issues are too many for one go: at most{" "}
                {JIRA_BULK_LIMIT}. Choose fewer.
              </p>
            ) : null}
          </div>
        )}
      </DialogBody>
      {results && failures.length > 0 ? (
        <DialogFooter>
          <Button
            onClick={() => {
              onDone(true);
            }}
          >
            Close
          </Button>
        </DialogFooter>
      ) : (
        <DialogFooter showCloseButton={!previewing} closeLabel="Cancel">
          {previewing ? (
            <>
              <Button
                variant="outline"
                disabled={send.isPending}
                onClick={() => {
                  setPreviewing(false);
                }}
              >
                Back
              </Button>
              <Button disabled={send.isPending || !ready} onClick={submit}>
                {send.isPending ? "Sending…" : CONFIRM[action]}
              </Button>
            </>
          ) : (
            <Button
              disabled={!ready}
              onClick={() => {
                setPreviewing(true);
              }}
            >
              Preview
            </Button>
          )}
        </DialogFooter>
      )}
    </>
  );
}

/**
 * One change to several Jira issues. Like every write it ends in a preview:
 * here, the list of issues and what will happen to each.
 */
export function BulkIssueDialog({
  action,
  families,
  moveTargets,
  qaField,
  hintOf,
  onClose,
}: {
  /** Null while the dialog is shut. */
  action: BulkAction | null;
  families: Array<IssueFamily>;
  moveTargets: Array<MoveTarget>;
  qaField: string | null;
  /** Said beside each Member an issue can be assigned to; see the form. */
  hintOf?: (memberId: string) => string | null;
  onClose: (changed: boolean) => void;
}) {
  return (
    <Dialog
      open={action !== null}
      onOpenChange={(next) => {
        if (!next) onClose(false);
      }}
    >
      <DialogContent>
        {action === null ? null : action === "assign" ? (
          <AssignIssuesForm
            families={families}
            hintOf={hintOf}
            onDone={onClose}
          />
        ) : (
          <BulkIssueForm
            key={action}
            action={action}
            families={families}
            moveTargets={moveTargets}
            qaField={qaField}
            onDone={onClose}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
