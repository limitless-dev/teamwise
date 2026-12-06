import { useState } from "react";

import {
  PEOPLE_SEARCH_MIN_LENGTH,
  type Member,
  type PersonLookup,
  type PersonSystem,
} from "@teamwise/contracts";
import { Avatar, Badge, Button, cn, SearchBox, Spinner } from "@teamwise/ui";

import { errorMessage } from "@/lib/api/client";
import { avatarUrl } from "@/lib/avatars";
import { usePeopleLookup } from "@/hooks/api/use-lookups";
import { useDebounced } from "@/hooks/use-debounced";

const SYSTEMS: ReadonlyArray<{ system: PersonSystem; name: string }> = [
  { system: "jira", name: "Jira" },
  { system: "gitlab", name: "GitLab" },
];

const same = (a: string | null | undefined, b: string | null | undefined) =>
  Boolean(a && b) && a!.toLowerCase() === b!.toLowerCase();

/** The Member who already has one of this person's usernames, if any. */
const holderOf = (person: PersonLookup, members: ReadonlyArray<Member>) =>
  members.find(
    (member) =>
      same(member.jiraUsername, person.jira?.username) ||
      same(member.gitlabUsername, person.gitlab?.username)
  ) ?? null;

/** GitLab's avatar first, then Jira's, leaving out a system that has none. */
const avatarsOf = (person: PersonLookup) =>
  (["gitlab", "jira"] as const).flatMap((system) => {
    const account = person[system];
    return account?.hasAvatar ? [avatarUrl(system, account.username)] : [];
  });

function Accounts({ person }: { person: PersonLookup }) {
  const found = SYSTEMS.filter(({ system }) => person[system]);
  const missing = SYSTEMS.filter(({ system }) => !person[system]);
  return (
    <span className="text-muted-foreground block truncate text-xs">
      {found.map(({ system, name }, index) => (
        <span key={system}>
          {index > 0 ? " · " : null}
          {name} <span className="font-mono">{person[system]!.username}</span>
        </span>
      ))}
      {missing.map(({ system, name }) => (
        <span key={system}> · not found in {name}</span>
      ))}
    </span>
  );
}

/**
 * Finds people in Jira and GitLab by name or username, each with their face,
 * and hands over the one chosen. Someone who is already a Member is listed
 * but cannot be chosen again.
 */
export function PersonSearch({
  id,
  members,
  onPick,
  autoFocus,
}: {
  id: string;
  /** Members who may not be offered again. */
  members: ReadonlyArray<Member>;
  onPick: (person: PersonLookup) => void;
  autoFocus?: boolean;
}) {
  const [text, setText] = useState("");
  const typed = text.trim();
  const search = useDebounced(typed);
  const lookup = usePeopleLookup(search);

  const longEnough = typed.length >= PEOPLE_SEARCH_MIN_LENGTH;
  const waiting = longEnough && (search !== typed || lookup.isFetching);
  const people = longEnough ? (lookup.data?.people ?? []) : [];
  const problems = longEnough ? (lookup.data?.problems ?? []) : [];

  const choose = (person: PersonLookup) => {
    setText("");
    onPick(person);
  };

  return (
    <div className="flex flex-col gap-2">
      <SearchBox
        id={id}
        value={text}
        placeholder="Name or username"
        autoComplete="off"
        spellCheck={false}
        autoFocus={autoFocus}
        onChange={(event) => {
          setText(event.target.value);
        }}
        onClear={() => {
          setText("");
        }}
        onKeyDown={(event) => {
          if (event.key !== "Enter") return;
          // Enter here chooses; it must not send the form around it.
          event.preventDefault();
          const first = people.find((person) => !holderOf(person, members));
          if (first && !waiting) choose(first);
        }}
      />

      {people.length > 0 ? (
        <ul
          aria-label="People found"
          className="flex max-h-60 flex-col gap-0.5 overflow-y-auto rounded-md border p-1"
        >
          {people.map((person) => {
            const holder = holderOf(person, members);
            return (
              <li
                key={`${person.jira?.username ?? ""}/${person.gitlab?.username ?? ""}`}
              >
                <Button
                  type="button"
                  variant="ghost"
                  disabled={holder !== null}
                  className="h-auto w-full justify-start gap-3 px-2 py-1.5 text-start font-normal"
                  onClick={() => {
                    choose(person);
                  }}
                >
                  <Avatar
                    name={person.displayName}
                    src={avatarsOf(person)}
                    size="sm"
                    className={cn(holder && "opacity-60")}
                  />
                  <span className="min-w-0 flex-1">
                    <span
                      className={cn(
                        "block truncate text-sm font-medium",
                        holder ? "text-disabled-foreground" : "text-foreground"
                      )}
                    >
                      {person.displayName}
                    </span>
                    <Accounts person={person} />
                  </span>
                  {holder ? (
                    <Badge variant="secondary">Already a Member</Badge>
                  ) : null}
                </Button>
              </li>
            );
          })}
        </ul>
      ) : null}

      <div role="status" className="text-muted-foreground text-sm empty:hidden">
        {lookup.isError && longEnough ? (
          <p>The search is unavailable: {errorMessage(lookup.error)}</p>
        ) : waiting && people.length === 0 ? (
          <p className="flex items-center gap-2">
            <Spinner aria-hidden />
            Searching Jira and GitLab
          </p>
        ) : longEnough &&
          !waiting &&
          people.length === 0 &&
          problems.length === 0 ? (
          <p>
            No one in Jira or GitLab matches &ldquo;{search}&rdquo;. You can
            still enter their usernames below.
          </p>
        ) : null}
        {problems.map(({ system, message }) => (
          <p key={system}>
            {system === "jira" ? "Jira" : "GitLab"} was not searched: {message}
          </p>
        ))}
      </div>
    </div>
  );
}
