import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { PencilIcon, PlusIcon, Trash2Icon, UsersIcon } from "lucide-react";
import { toast } from "sonner";

import { DISCIPLINE_LABELS, type Member } from "@teamwise/contracts";
import {
  Badge,
  Button,
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  SearchBox,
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
import { usePages } from "@/hooks/use-table";
import { ConfirmDialog } from "@/components/confirm-dialog";
import { TablePager } from "@/components/dashboard/table-pager";
import { Page } from "@/components/layout/page";
import { QueryError } from "@/components/layout/query-error";
import { MemberAvatar } from "@/components/members/member-avatar";
import { MemberFormDialog } from "@/components/members/member-form-dialog";
import { PlaceholdersCard } from "@/components/placeholders/placeholders-card";

const Missing = () => <span className="text-muted-foreground">Not set</span>;

const NO_MEMBERS: Array<Member> = [];

/** Whether every word of the search is in the Member's name, usernames or Teams. */
function matches(member: Member, words: ReadonlyArray<string>): boolean {
  const text = [
    member.displayName,
    member.jiraUsername,
    member.gitlabUsername,
    ...member.disciplines,
    ...member.teams.flatMap((team) => [team.name, team.projectName]),
  ]
    .join(" ")
    .toLowerCase();
  return words.every((word) => text.includes(word));
}

function MembersPage() {
  const members = useMembers();
  const remove = useDeleteMember();
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Member | null>(null);
  const [deleting, setDeleting] = useState<Member | null>(null);

  const [query, setQuery] = useState("");

  const rows = members.data ?? NO_MEMBERS;
  const found = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    return words.length === 0
      ? rows
      : rows.filter((member) => matches(member, words));
  }, [rows, query]);
  const pages = usePages(found, 20, "members");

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
        <>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <SearchBox
              size="sm"
              aria-label="Search Members"
              placeholder="Search by name, username or Team"
              className="w-72 max-w-full"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
              }}
              onClear={() => {
                setQuery("");
              }}
            />
            {query.trim() !== "" && !members.isPending ? (
              <p role="status" className="text-muted-foreground text-sm">
                {found.length} of {rows.length} Members
              </p>
            ) : null}
          </div>
          {found.length === 0 && !members.isPending ? (
            <p className="text-muted-foreground text-sm">
              No Member matches &ldquo;{query.trim()}&rdquo;.
            </p>
          ) : (
            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Jira username</TableHead>
                    <TableHead>GitLab username</TableHead>
                    <TableHead>Works on</TableHead>
                    <TableHead>Teams</TableHead>
                    <TableHead className="w-0">
                      <span className="sr-only">Actions</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pages.visible.map((member) => (
                    <TableRow key={member.id}>
                      <TableCell className="font-medium">
                        <span className="inline-flex items-center gap-2">
                          <MemberAvatar member={member} size="sm" />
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
                        {member.disciplines.length === 0 ? (
                          <Missing />
                        ) : (
                          member.disciplines
                            .map((discipline) => DISCIPLINE_LABELS[discipline])
                            .join(", ")
                        )}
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
              <TablePager pages={pages} noun="Members" className="px-4" />
            </div>
          )}
        </>
      )}

      <PlaceholdersCard />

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
