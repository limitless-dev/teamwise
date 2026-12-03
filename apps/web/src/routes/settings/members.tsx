import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { PencilIcon, PlusIcon, Trash2Icon, UsersIcon } from "lucide-react";
import { toast } from "sonner";

import type { Member } from "@teamwise/contracts";
import {
  Avatar,
  Badge,
  Button,
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@teamwise/ui";

import { errorMessage } from "@/lib/api/client";
import {
  membersQueryOptions,
  useDeleteMember,
  useMembers,
} from "@/hooks/api/use-members";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { Page } from "@/components/layout/page";
import { QueryError } from "@/components/layout/query-error";
import { MemberFormDialog } from "@/components/members/member-form-dialog";

const Missing = () => <span className="text-muted-foreground">Not set</span>;

function MembersPage() {
  const members = useMembers();
  const remove = useDeleteMember();
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Member | null>(null);
  const [deleting, setDeleting] = useState<Member | null>(null);

  const rows = members.data ?? [];

  return (
    <Page
      title="Members"
      description="The people you work with. A Member can belong to Teams in several Projects; Teams are edited on each Project."
      actions={
        <Button
          onClick={() => {
            setCreating(true);
          }}
        >
          <PlusIcon data-icon="inline-start" />
          Add a Member
        </Button>
      }
    >
      {members.isError ? (
        <QueryError
          error={members.error}
          onRetry={() => void members.refetch()}
        />
      ) : !members.isPending && rows.length === 0 ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <UsersIcon />
            </EmptyMedia>
            <EmptyTitle>No Members yet</EmptyTitle>
            <EmptyDescription>
              Add the people on your Teams with their Jira and GitLab usernames,
              so their work can be grouped per person.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button
              onClick={() => {
                setCreating(true);
              }}
            >
              <PlusIcon data-icon="inline-start" />
              Add a Member
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Jira username</TableHead>
                <TableHead>GitLab username</TableHead>
                <TableHead>Teams</TableHead>
                <TableHead className="w-0">
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((member) => (
                <TableRow key={member.id}>
                  <TableCell className="font-medium">
                    <span className="inline-flex items-center gap-2">
                      <Avatar name={member.displayName} size="sm" />
                      {member.displayName}
                    </span>
                  </TableCell>
                  <TableCell className="font-mono text-xs">
                    {member.jiraUsername ?? <Missing />}
                  </TableCell>
                  <TableCell className="font-mono text-xs">
                    {member.gitlabUsername ?? <Missing />}
                  </TableCell>
                  <TableCell>
                    {member.teams.length === 0 ? (
                      <span className="text-muted-foreground">None</span>
                    ) : (
                      <div className="flex flex-wrap gap-1">
                        {member.teams.map((team) => (
                          <Badge key={team.id} variant="secondary">
                            {team.projectName} / {team.name}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Edit ${member.displayName}`}
                        onClick={() => {
                          setEditing(member);
                        }}
                      >
                        <PencilIcon />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Delete ${member.displayName}`}
                        onClick={() => {
                          setDeleting(member);
                        }}
                      >
                        <Trash2Icon />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <MemberFormDialog open={creating} onOpenChange={setCreating} />
      <MemberFormDialog
        open={editing !== null}
        onOpenChange={(open) => {
          if (!open) setEditing(null);
        }}
        member={editing ?? undefined}
      />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => {
          if (!open) setDeleting(null);
        }}
        title={`Delete ${deleting?.displayName ?? "this Member"}?`}
        description="They are removed from every Team. Nothing changes in Jira or GitLab."
        confirmLabel="Delete Member"
        pending={remove.isPending}
        onConfirm={() => {
          if (!deleting) return;
          remove.mutate(deleting.id, {
            onSuccess: () => {
              setDeleting(null);
            },
            onError: (error) => toast.error(errorMessage(error)),
          });
        }}
      />
    </Page>
  );
}

export const Route = createFileRoute("/settings/members")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(membersQueryOptions()),
  component: MembersPage,
});
