import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { UserPenIcon } from "lucide-react";
import { toast } from "sonner";

import type { Author, AuthorSorting, Member } from "@teamwise/contracts";
import {
  Button,
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  NativeSelect,
  NativeSelectOptGroup,
  NativeSelectOption,
  SearchBox,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@teamwise/ui";

import { errorMessage } from "@/lib/api/client";
import { plural, timeAgo } from "@/lib/format";
import {
  authorsQueryOptions,
  useAuthors,
  useSortAuthors,
} from "@/hooks/api/use-insights";
import { membersQueryOptions, useMembers } from "@/hooks/api/use-members";
import { usePages } from "@/hooks/use-table";
import { TablePager } from "@/components/dashboard/table-pager";
import { Page } from "@/components/layout/page";
import { QueryError } from "@/components/layout/query-error";

const NO_AUTHORS: Array<Author> = [];
const NO_MEMBERS: Array<Member> = [];
const MEMBER = "member:";

/** One choice in the list: a standing, or one particular Member. */
const valueOf = (author: Pick<Author, "standing" | "memberId">) =>
  author.standing === "member"
    ? `${MEMBER}${author.memberId}`
    : author.standing;

const toSorting = (email: string, value: string): AuthorSorting =>
  value.startsWith(MEMBER)
    ? { email, standing: "member", memberId: value.slice(MEMBER.length) }
    : { email, standing: value as AuthorSorting["standing"], memberId: null };

function AuthorsPage() {
  const authors = useAuthors();
  const members = useMembers();
  const sort = useSortAuthors();
  const [query, setQuery] = useState("");

  const rows = authors.data?.authors ?? NO_AUTHORS;
  const people = members.data ?? NO_MEMBERS;
  const nameOf = useMemo(
    () => new Map(people.map((member) => [member.id, member.displayName])),
    [people]
  );
  const found = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    return words.length === 0
      ? rows
      : rows.filter((author) => {
          const text = `${author.name} ${author.email}`.toLowerCase();
          return words.every((word) => text.includes(word));
        });
  }, [rows, query]);
  const pages = usePages(found, 20, "authors");

  const suggested = rows.filter((author) => author.suggestion !== null);
  const unsorted = rows.filter((author) => author.standing === "unsorted");
  const apply = (sortings: Array<AuthorSorting>) => {
    sort.mutate(sortings, {
      onError: (error) => toast.error(errorMessage(error)),
    });
  };

  return (
    <Page
      className="max-w-6xl"
      title="Authors"
      description="Everyone named in the history of your Repositories. Say once who each is: a Member, someone who has left, or a bot or outsider to ignore. The Insights count people and lost knowledge from this."
      freshness={authors.data?.freshness}
      actions={
        suggested.length > 0 ? (
          <Button
            disabled={sort.isPending}
            onClick={() => {
              apply(
                suggested.map((author) => ({
                  email: author.email,
                  standing: author.suggestion!.standing,
                  memberId: author.suggestion!.memberId,
                }))
              );
            }}
          >
            Apply {plural(suggested.length, "suggestion")}
          </Button>
        ) : null
      }
    >
      {authors.isError ? (
        <QueryError
          error={authors.error}
          onRetry={() => void authors.refetch()}
        />
      ) : authors.isPending ? (
        <Skeleton className="h-96 w-full" />
      ) : rows.length === 0 ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <UserPenIcon />
            </EmptyMedia>
            <EmptyTitle>No history read yet</EmptyTitle>
            <EmptyDescription>
              Authors appear once teamwise has cloned a Repository. Add one
              under{" "}
              <Link
                to="/settings/projects"
                className="text-foreground underline underline-offset-4"
              >
                Projects
              </Link>
              , then press Refresh now.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <SearchBox
              size="sm"
              aria-label="Search Authors"
              placeholder="Search by name or address"
              className="w-72 max-w-full"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
              }}
              onClear={() => {
                setQuery("");
              }}
            />
            <p role="status" className="text-muted-foreground text-sm">
              {unsorted.length === 0
                ? `All ${plural(rows.length, "Author")} sorted`
                : `${unsorted.length} of ${plural(rows.length, "Author")} still to sort`}
            </p>
          </div>
          {found.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              No Author matches &ldquo;{query.trim()}&rdquo;.
            </p>
          ) : (
            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Author</TableHead>
                    <TableHead className="text-end">Changes</TableHead>
                    <TableHead>Last change</TableHead>
                    <TableHead>Repositories</TableHead>
                    <TableHead>Who they are</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pages.visible.map((author) => (
                    <TableRow key={author.email}>
                      <TableCell className="whitespace-normal">
                        <div className="font-medium">{author.name}</div>
                        <div className="text-muted-foreground font-mono text-xs break-all">
                          {author.email}
                        </div>
                      </TableCell>
                      <TableCell className="text-end tabular-nums">
                        {author.commits}
                      </TableCell>
                      <TableCell className="text-muted-foreground whitespace-nowrap">
                        {author.lastAt ? timeAgo(author.lastAt) : "Unknown"}
                      </TableCell>
                      <TableCell className="text-muted-foreground whitespace-normal">
                        {author.repositories.join(", ")}
                      </TableCell>
                      <TableCell className="whitespace-normal">
                        <NativeSelect
                          size="sm"
                          aria-label={`Who ${author.name} is`}
                          value={valueOf(author)}
                          disabled={sort.isPending}
                          onChange={(event) => {
                            apply([
                              toSorting(author.email, event.target.value),
                            ]);
                          }}
                        >
                          <NativeSelectOption value="unsorted">
                            Not sorted
                          </NativeSelectOption>
                          <NativeSelectOption value="left">
                            Has left
                          </NativeSelectOption>
                          <NativeSelectOption value="ignored">
                            Ignore: a bot or an outsider
                          </NativeSelectOption>
                          <NativeSelectOptGroup label="A Member">
                            {people.map((member) => (
                              <NativeSelectOption
                                key={member.id}
                                value={`${MEMBER}${member.id}`}
                              >
                                {member.displayName}
                              </NativeSelectOption>
                            ))}
                          </NativeSelectOptGroup>
                        </NativeSelect>
                        {author.suggestion ? (
                          <div className="text-muted-foreground mt-1 text-xs text-pretty">
                            Suggested:{" "}
                            {author.suggestion.memberId
                              ? (nameOf.get(author.suggestion.memberId) ??
                                "a Member")
                              : "ignore"}
                            . {author.suggestion.reason}
                          </div>
                        ) : null}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <TablePager pages={pages} noun="Authors" />
            </div>
          )}
        </>
      )}
    </Page>
  );
}

export const Route = createFileRoute("/settings/authors")({
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(authorsQueryOptions()),
      context.queryClient.ensureQueryData(membersQueryOptions()),
    ]),
  component: AuthorsPage,
});
