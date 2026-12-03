import { useState } from "react";
import { Link } from "@tanstack/react-router";

import { teamInputSchema, type Member, type Team } from "@teamwise/contracts";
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
  FieldGroup,
  Input,
  Label,
} from "@teamwise/ui";

import { ApiRequestError, errorMessage } from "@/lib/api/client";
import { useSaveTeam } from "@/hooks/api/use-projects";
import { FormError, FormField } from "@/components/form-field";

/** Mounted only while the dialog is open, so it always starts from `team`. */
function TeamForm({
  projectId,
  team,
  members,
  onDone,
}: {
  projectId: string;
  team?: Team;
  members: ReadonlyArray<Member>;
  onDone: () => void;
}) {
  const save = useSaveTeam(projectId, team?.id);
  const [name, setName] = useState(team?.name ?? "");
  const [memberIds, setMemberIds] = useState<ReadonlySet<string>>(
    () => new Set(team?.memberIds ?? [])
  );
  const [problem, setProblem] = useState<string | null>(null);

  const toggle = (memberId: string, checked: boolean) => {
    setMemberIds((current) => {
      const next = new Set(current);
      if (checked) next.add(memberId);
      else next.delete(memberId);
      return next;
    });
  };

  const submit = () => {
    const parsed = teamInputSchema.safeParse({
      name,
      memberIds: [...memberIds],
    });
    if (!parsed.success) {
      setProblem(parsed.error.issues[0]?.message ?? "Check this value");
      return;
    }
    setProblem(null);
    save.mutate(parsed.data, { onSuccess: onDone });
  };

  const duplicate =
    save.error instanceof ApiRequestError &&
    save.error.code === "already_exists";

  return (
    <form
      className="contents"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <DialogHeader>
        <DialogTitle>{team ? "Edit Team" : "Add a Team"}</DialogTitle>
        <DialogDescription>
          A named group of Members in this Project, the way you organise people.
          It does not affect Jira or GitLab permissions.
        </DialogDescription>
      </DialogHeader>
      <DialogBody>
        <FieldGroup>
          <FormField
            id="team-name"
            label="Name"
            error={
              problem ??
              (duplicate
                ? "This Project already has a Team with this name"
                : undefined)
            }
          >
            <Input
              id="team-name"
              value={name}
              autoComplete="off"
              aria-invalid={Boolean(problem) || duplicate}
              onChange={(event) => {
                setName(event.target.value);
                setProblem(null);
              }}
            />
          </FormField>

          <div className="flex flex-col gap-2">
            <span id="team-members-label" className="text-sm font-medium">
              Members
            </span>
            {members.length === 0 ? (
              <p className="text-muted-foreground text-sm">
                There are no Members yet.{" "}
                <Button
                  variant="link"
                  className="h-auto p-0"
                  render={<Link to="/settings/members" />}
                >
                  Add Members
                </Button>{" "}
                first, then come back to put them in this Team.
              </p>
            ) : (
              <ul
                aria-labelledby="team-members-label"
                className="flex max-h-64 flex-col gap-1 overflow-y-auto rounded-md border p-2"
              >
                {members.map((member) => {
                  const id = `team-member-${member.id}`;
                  return (
                    <li
                      key={member.id}
                      className="flex items-center gap-2.5 rounded-sm px-1.5 py-1"
                    >
                      <Checkbox
                        id={id}
                        checked={memberIds.has(member.id)}
                        onCheckedChange={(checked) => {
                          toggle(member.id, checked);
                        }}
                      />
                      <Label htmlFor={id} className="flex-1 font-normal">
                        {member.displayName}
                      </Label>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {save.isError && !duplicate ? (
            <FormError message={errorMessage(save.error)} />
          ) : null}
        </FieldGroup>
      </DialogBody>
      <DialogFooter showCloseButton closeLabel="Cancel">
        <Button type="submit" disabled={save.isPending}>
          {team ? "Save changes" : "Add Team"}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function TeamDialog({
  open,
  onOpenChange,
  projectId,
  team,
  members,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
  /** Given: edit this Team. Omitted: add one. */
  team?: Team;
  members: ReadonlyArray<Member>;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <TeamForm
          projectId={projectId}
          team={team}
          members={members}
          onDone={() => {
            onOpenChange(false);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
