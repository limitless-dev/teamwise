import { useRef } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";

import {
  DISCIPLINE_LABELS,
  DISCIPLINES,
  memberInputSchema,
  type Member,
  type MemberData,
  type MemberInput,
  type PersonLookup,
} from "@teamwise/contracts";
import {
  Avatar,
  Button,
  Checkbox,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FieldDescription,
  FieldGroup,
  FieldLegend,
  FieldSet,
  Input,
  InputAffix,
  InputGroup,
  Label,
} from "@teamwise/ui";

import { avatarSources } from "@/lib/avatars";
import { applyServerError } from "@/lib/form";
import { useMembers, useSaveMember } from "@/hooks/api/use-members";
import { useDebounced } from "@/hooks/use-debounced";
import { FormError, FormField } from "@/components/form-field";

import { PersonSearch } from "./person-search";

const FIELDS = ["displayName", "jiraUsername", "gitlabUsername"] as const;

const NO_MEMBERS: Array<Member> = [];

/** Mounted only while the dialog is open, so it always starts from `member`. */
function MemberForm({
  member,
  onDone,
}: {
  member?: Member;
  onDone: () => void;
}) {
  const save = useSaveMember(member?.id);
  const members = useMembers().data ?? NO_MEMBERS;
  const form = useForm<MemberInput, unknown, MemberData>({
    resolver: zodResolver(memberInputSchema),
    defaultValues: {
      displayName: member?.displayName ?? "",
      jiraUsername: member?.jiraUsername ?? "",
      gitlabUsername: member?.gitlabUsername ?? "",
      disciplines: member?.disciplines ?? [],
    },
  });
  const { errors } = form.formState;

  const [name, jiraUsername, gitlabUsername] = useWatch({
    control: form.control,
    name: FIELDS,
  });
  // The face follows the usernames once typing pauses, not on every letter.
  const shownJira = useDebounced(jiraUsername ?? "", 400);
  const shownGitlab = useDebounced(gitlabUsername ?? "", 400);

  // The name the last pick filled in. Another pick may replace that name,
  // but never one the lead typed.
  const pickedName = useRef<string | null>(null);

  /**
   * A pick fills in what it knows and leaves the rest, so someone whose two
   * accounts were found apart is put together with two picks.
   */
  const pick = (person: PersonLookup) => {
    const set = (field: (typeof FIELDS)[number], value: string) => {
      form.setValue(field, value, { shouldDirty: true, shouldValidate: true });
    };
    const current = form.getValues("displayName").trim();
    if (current === "" || current === pickedName.current) {
      set("displayName", person.displayName);
      pickedName.current = person.displayName;
    }
    if (person.jira) set("jiraUsername", person.jira.username);
    if (person.gitlab) set("gitlabUsername", person.gitlab.username);
    form.clearErrors("root");
  };

  const submit = form.handleSubmit((data) => {
    save.mutate(data, {
      onSuccess: onDone,
      onError: (error) => {
        applyServerError(error, form.setError, FIELDS);
      },
    });
  });

  return (
    <form onSubmit={(event) => void submit(event)} className="contents">
      <DialogHeader>
        <DialogTitle>{member ? "Edit Member" : "Add a Member"}</DialogTitle>
        <DialogDescription>
          The usernames are how teamwise recognises this person&apos;s issues
          and Merge Requests.
        </DialogDescription>
      </DialogHeader>
      <DialogBody>
        <FieldGroup>
          <FormField
            id="member-search"
            label="Find them in Jira and GitLab"
            description="Choosing someone fills in the name and usernames below."
          >
            <PersonSearch
              id="member-search"
              members={members.filter((other) => other.id !== member?.id)}
              onPick={pick}
              autoFocus={!member}
            />
          </FormField>
          <FormField
            id="member-name"
            label="Name"
            error={errors.displayName?.message}
          >
            <div className="flex items-center gap-3">
              <Avatar
                name={name}
                src={avatarSources({ gitlab: shownGitlab, jira: shownJira })}
              />
              <Input
                id="member-name"
                autoComplete="off"
                aria-invalid={Boolean(errors.displayName)}
                {...form.register("displayName")}
              />
            </div>
          </FormField>
          <FormField
            id="member-jira"
            label="Jira username"
            description="The name used to tag them in Jira, without the @."
            error={errors.jiraUsername?.message}
          >
            <InputGroup>
              <InputAffix aria-hidden>@</InputAffix>
              <Input
                id="member-jira"
                autoComplete="off"
                spellCheck={false}
                aria-invalid={Boolean(errors.jiraUsername)}
                {...form.register("jiraUsername")}
              />
            </InputGroup>
          </FormField>
          <FormField
            id="member-gitlab"
            label="GitLab username"
            description="As in their GitLab profile address, without the @."
            error={errors.gitlabUsername?.message}
          >
            <InputGroup>
              <InputAffix aria-hidden>@</InputAffix>
              <Input
                id="member-gitlab"
                autoComplete="off"
                spellCheck={false}
                aria-invalid={Boolean(errors.gitlabUsername)}
                {...form.register("gitlabUsername")}
              />
            </InputGroup>
          </FormField>
          <Controller
            control={form.control}
            name="disciplines"
            render={({ field }) => {
              const chosen = field.value ?? [];
              return (
                <FieldSet className="gap-2">
                  <FieldLegend variant="label" className="mb-0">
                    Works on
                  </FieldLegend>
                  <div className="flex flex-wrap gap-x-6 gap-y-2">
                    {DISCIPLINES.map((discipline) => (
                      <Label
                        key={discipline}
                        className="flex items-center gap-2 font-normal"
                      >
                        <Checkbox
                          size="sm"
                          checked={chosen.includes(discipline)}
                          onCheckedChange={(checked) => {
                            field.onChange(
                              checked
                                ? [...chosen, discipline]
                                : chosen.filter((one) => one !== discipline)
                            );
                          }}
                        />
                        {DISCIPLINE_LABELS[discipline]}
                      </Label>
                    ))}
                  </div>
                  <FieldDescription>
                    When a story is assigned to them, its Sub-tasks for these
                    parts are offered to them too.
                  </FieldDescription>
                </FieldSet>
              );
            }}
          />
          <FormError message={errors.root?.message} />
        </FieldGroup>
      </DialogBody>
      <DialogFooter showCloseButton closeLabel="Cancel">
        <Button type="submit" disabled={save.isPending}>
          {member ? "Save changes" : "Add Member"}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function MemberFormDialog({
  open,
  onOpenChange,
  member,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Given: edit this Member. Omitted: add a new one. */
  member?: Member;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <MemberForm
          member={member}
          onDone={() => {
            onOpenChange(false);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
