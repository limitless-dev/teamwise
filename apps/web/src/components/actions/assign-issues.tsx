import { useState } from "react";
import { toast } from "sonner";

import {
  JIRA_BULK_LIMIT,
  type AssigneeChoice,
  type Discipline,
  type JiraBulkChange,
  type SprintIssue,
} from "@teamwise/contracts";
import {
  Button,
  Checkbox,
  DialogBody,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FieldDescription,
  FieldLegend,
  FieldSet,
  Label,
  SelectInput,
} from "@teamwise/ui";

import { errorMessage } from "@/lib/api/client";
import { plural } from "@/lib/format";
import { useBulkIssues } from "@/hooks/api/use-actions";
import { useIdentity } from "@/hooks/api/use-app-info";
import { useMembers } from "@/hooks/api/use-members";
import { FormError, FormField } from "@/components/form-field";
import { isOpen, type IssueFamily } from "@/components/sprints/sprint-helpers";
import {
  groupByPart,
  type PartGroup,
} from "@/components/sprints/subtask-parts";

import { Lines, Results, SendPreview, type Line } from "./parts";

const ME = "me";
const NOBODY = "nobody";
/** Chosen for a picker whose issues are to stay with whoever has them. */
const LEAVE = "leave";

/** Someone a picker can name, and what they work on. */
interface Person {
  choice: AssigneeChoice;
  name: string;
  disciplines: ReadonlyArray<Discipline>;
}

/**
 * Assigns the chosen issues, and with a story the Sub-tasks under it: each
 * part of the story (frontend, backend, whatever else its Sub-tasks say) has
 * its own picker, and a part the story's person works on follows them until
 * the lead says otherwise. Mounted fresh each time the dialog opens.
 */
export function AssignIssuesForm({
  families,
  hintOf,
  onDone,
}: {
  /** The chosen issues, each with the Sub-tasks under it. */
  families: Array<IssueFamily>;
  /**
   * Something to say beside a Member in the pickers, such as what they hold
   * already. Null or absent: only the name.
   */
  hintOf?: (memberId: string) => string | null;
  /** `changed`: something was sent, so the choice is no longer current. */
  onDone: (changed: boolean) => void;
}) {
  const members = useMembers();
  const identity = useIdentity();
  const send = useBulkIssues();

  const [previewing, setPreviewing] = useState(false);
  const [who, setWho] = useState("");
  // Only what the lead chose by hand: the rest follows the story's person.
  const [byHand, setByHand] = useState<Record<string, string>>({});
  const [onlyUnheld, setOnlyUnheld] = useState(true);

  const chosen = families.map((family) => family.issue);
  const ticked = new Set(chosen.map((issue) => issue.key));
  // A Sub-task that was ticked itself goes with the chosen issues.
  const parts = groupByPart(
    families.flatMap((family) =>
      family.subtasks.filter(
        (subtask) => isOpen(subtask) && !ticked.has(subtask.key)
      )
    )
  );

  const me = identity.data?.jira.status === "ok" ? identity.data.jira : null;
  const assignable = (members.data ?? []).filter(
    (member) => member.jiraUsername
  );
  const personOf = (value: string): Person | null => {
    if (value === NOBODY) {
      return { choice: { who: "nobody" }, name: "nobody", disciplines: [] };
    }
    if (value === ME && me) {
      return {
        choice: { who: "me" },
        name: me.displayName,
        disciplines:
          assignable.find((member) => member.jiraUsername === me.username)
            ?.disciplines ?? [],
      };
    }
    const member = assignable.find((candidate) => candidate.id === value);
    return member
      ? {
          choice: { who: "member", memberId: member.id },
          name: member.displayName,
          disciplines: member.disciplines,
        }
      : null;
  };

  const person = personOf(who);
  const valueOf = (part: PartGroup) =>
    byHand[part.id] ??
    (part.discipline && person?.disciplines.includes(part.discipline)
      ? who
      : LEAVE);
  const follows = parts.filter(
    (part) => byHand[part.id] === undefined && valueOf(part) !== LEAVE
  );

  // What goes to whom, and what is listed only to say why it stays.
  const plan: Array<{ issue: SprintIssue; to: string; skipped?: string }> = [
    ...(person ? chosen.map((issue) => ({ issue, to: who })) : []),
    ...parts.flatMap((part) => {
      const to = valueOf(part);
      if (!personOf(to)) return [];
      return part.subtasks.map((issue) => ({
        issue,
        to,
        skipped:
          onlyUnheld && issue.assignee
            ? `Left as it is: ${issue.assignee.displayName} holds it.`
            : undefined,
      }));
    }),
  ];
  // Read story by story: each one, then what happens under it.
  const place = new Map(
    families.flatMap((family, index) =>
      [family.issue, ...family.subtasks].map(
        (issue, under) => [issue.key, index * 1000 + under] as const
      )
    )
  );
  plan.sort(
    (a, b) => (place.get(a.issue.key) ?? 0) - (place.get(b.issue.key) ?? 0)
  );
  const sent = plan.filter((entry) => !entry.skipped);
  const tooMany = sent.length > JIRA_BULK_LIMIT;
  const ready = sent.length > 0 && !tooMany;

  const lines: Array<Line> = plan.map(({ issue, to, skipped }) => ({
    key: issue.key,
    summary: issue.summary,
    change: `${issue.assignee?.displayName ?? "nobody"} → ${personOf(to)?.name}`,
    skipped,
  }));

  const results = send.data;
  const failures = results?.filter((result) => !result.succeeded) ?? [];

  const submit = () => {
    const shares = [...new Set(sent.map((entry) => entry.to))].flatMap((to) => {
      const share = personOf(to);
      return share
        ? [
            {
              to: share.choice,
              issueKeys: sent
                .filter((entry) => entry.to === to)
                .map((entry) => entry.issue.key),
            },
          ]
        : [];
    });
    const [first] = shares;
    if (!first) return;
    const change: JiraBulkChange =
      shares.length === 1
        ? { type: "assign", to: first.to }
        : { type: "assign_each", shares };
    send.mutate(
      { issueKeys: sent.map((entry) => entry.issue.key), change },
      {
        onSuccess: (outcome) => {
          const done = outcome.filter((result) => result.succeeded).length;
          if (done === outcome.length) {
            toast.success(`${plural(done, "issue")} assigned`);
            onDone(true);
          }
          // Otherwise the dialog stays, showing which ones were refused.
        },
      }
    );
  };

  const hinted = (name: string, memberId: string | undefined) => {
    const hint = memberId ? hintOf?.(memberId) : null;
    return hint ? `${name} · ${hint}` : name;
  };
  const people = [
    ...(me
      ? [
          {
            value: ME,
            label: hinted(
              `Me (${me.displayName})`,
              assignable.find((member) => member.jiraUsername === me.username)
                ?.id
            ),
          },
        ]
      : []),
    ...assignable.map((candidate) => ({
      value: candidate.id,
      label: hinted(candidate.displayName, candidate.id),
    })),
    { value: NOBODY, label: "Nobody" },
  ];
  const subtaskCount = parts.reduce(
    (count, part) => count + part.subtasks.length,
    0
  );
  const anyHeld = parts.some((part) =>
    part.subtasks.some((subtask) => subtask.assignee)
  );
  const nobodySaid =
    members.data !== undefined &&
    assignable.every((member) => member.disciplines.length === 0);
  const keys = chosen.map((issue) => issue.key).join(", ");

  return (
    <>
      <DialogHeader>
        <DialogTitle>Assign {plural(chosen.length, "issue")}</DialogTitle>
        <DialogDescription>
          {subtaskCount > 0
            ? `${keys}, with ${plural(subtaskCount, "open Sub-task")} under ${chosen.length === 1 ? "it" : "them"}.`
            : keys}
        </DialogDescription>
      </DialogHeader>
      <DialogBody>
        {results && failures.length > 0 ? (
          <Results results={results} />
        ) : previewing ? (
          <div className="space-y-3">
            <SendPreview
              heading={`${plural(sent.length, "issue")} will change in Jira`}
              sender={me?.displayName ?? null}
            />
            <Lines lines={lines} />
            <FormError
              message={send.error ? errorMessage(send.error) : undefined}
            />
          </div>
        ) : (
          <div className="space-y-5">
            <FormField
              id="assign-person"
              label="Assign to"
              description="Members with a Jira username are listed. Add others under Settings > Members."
            >
              <SelectInput
                id="assign-person"
                className="w-full"
                placeholder="Choose…"
                value={who}
                onValueChange={setWho}
                options={[
                  ...people,
                  ...(parts.length > 0
                    ? [
                        {
                          value: LEAVE,
                          label:
                            chosen.length === 1
                              ? "Leave it as it is"
                              : "Leave them as they are",
                        },
                      ]
                    : []),
                ]}
              />
            </FormField>
            {parts.length > 0 ? (
              <FieldSet className="gap-3">
                <FieldLegend variant="label" className="mb-0">
                  {chosen.length === 1 ? "Its Sub-tasks" : "Their Sub-tasks"}
                </FieldLegend>
                <FieldDescription>
                  {follows.length > 0 && person
                    ? `${follows.map((part) => part.label).join(" and ")} ${follows.length === 1 ? "follows" : "follow"} ${person.name}, who works on ${follows.length === 1 ? "it" : "them"}. Change any part here.`
                    : nobodySaid
                      ? "Say who works on frontend and who on backend under Settings > Members, and those parts will follow the person you assign the story to."
                      : "A part the story's person works on follows them. Choose who takes the rest."}
                </FieldDescription>
                <ul className="divide-y rounded-md border">
                  {parts.map((part) => {
                    const id = `assign-part-${part.id}`;
                    const [only] = part.subtasks;
                    return (
                      <li
                        key={part.id}
                        className="flex flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-2"
                      >
                        <Label
                          htmlFor={id}
                          className="min-w-0 flex-1 basis-40 flex-col items-start gap-0.5 font-normal"
                        >
                          <span
                            className={
                              part.alone ? "font-mono text-xs" : "font-medium"
                            }
                          >
                            {part.label}
                          </span>
                          <span className="text-muted-foreground max-w-full truncate text-xs">
                            {part.alone && only
                              ? only.summary
                              : part.subtasks.map((one) => one.key).join(", ")}
                          </span>
                        </Label>
                        <SelectInput
                          id={id}
                          size="sm"
                          className="w-52 max-w-full"
                          value={valueOf(part)}
                          onValueChange={(value) => {
                            setByHand((current) => ({
                              ...current,
                              [part.id]: value,
                            }));
                          }}
                          options={[
                            {
                              value: LEAVE,
                              label:
                                part.subtasks.length === 1
                                  ? "Leave it as it is"
                                  : "Leave them as they are",
                            },
                            ...people,
                          ]}
                        />
                      </li>
                    );
                  })}
                </ul>
                {anyHeld ? (
                  <Label className="flex items-center gap-2 font-normal">
                    <Checkbox
                      size="sm"
                      checked={onlyUnheld}
                      onCheckedChange={(checked) => {
                        setOnlyUnheld(checked);
                      }}
                    />
                    Only the Sub-tasks nobody holds yet
                  </Label>
                ) : null}
              </FieldSet>
            ) : null}
            {tooMany ? (
              <p role="alert" className="text-destructive text-sm">
                {sent.length} issues are too many for one go: at most{" "}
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
                {send.isPending ? "Sending…" : "Assign"}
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
