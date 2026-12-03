import { useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";

import {
  memberInputSchema,
  type Member,
  type MemberData,
  type MemberInput,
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
  InputAffix,
  InputGroup,
} from "@teamwise/ui";

import { applyServerError } from "@/lib/form";
import { useSaveMember } from "@/hooks/api/use-members";
import { FormError, FormField } from "@/components/form-field";

const FIELDS = ["displayName", "jiraUsername", "gitlabUsername"] as const;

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
  const save = useSaveMember(member?.id);
  const form = useForm<MemberInput, unknown, MemberData>({
    resolver: zodResolver(memberInputSchema),
    defaultValues: { displayName: "", jiraUsername: "", gitlabUsername: "" },
  });
  const { errors } = form.formState;

  useEffect(() => {
    if (!open) return;
    form.reset({
      displayName: member?.displayName ?? "",
      jiraUsername: member?.jiraUsername ?? "",
      gitlabUsername: member?.gitlabUsername ?? "",
    });
  }, [open, member, form]);

  const submit = form.handleSubmit((data) => {
    save.mutate(data, {
      onSuccess: () => {
        onOpenChange(false);
      },
      onError: (error) => {
        applyServerError(error, form.setError, FIELDS);
      },
    });
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={(event) => void submit(event)} className="contents">
          <DialogHeader>
            <DialogTitle>{member ? "Edit Member" : "Add a Member"}</DialogTitle>
            <DialogDescription>
              The usernames are how teamwise recognises this person&apos;s
              issues and Merge Requests.
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <FieldGroup>
              <FormField
                id="member-name"
                label="Name"
                error={errors.displayName?.message}
              >
                <Input
                  id="member-name"
                  autoComplete="off"
                  aria-invalid={Boolean(errors.displayName)}
                  {...form.register("displayName")}
                />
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
              <FormError message={errors.root?.message} />
            </FieldGroup>
          </DialogBody>
          <DialogFooter showCloseButton closeLabel="Cancel">
            <Button type="submit" disabled={save.isPending}>
              {member ? "Save changes" : "Add Member"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
