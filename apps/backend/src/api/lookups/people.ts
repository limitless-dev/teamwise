import type { PersonAccount, PersonLookup } from "@teamwise/contracts";

/** A Jira account as the people search needs it. */
export type JiraPerson = PersonAccount & { email: string | null };
export type GitlabPerson = PersonAccount;

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** A name with case, accents, bracketed notes and spacing set aside. */
const plainName = (name: string) =>
  name
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/\(.*?\)/g, " ")
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .join(" ");

const localPart = (email: string | null) => email?.split("@")[0] ?? null;

/**
 * Puts Jira and GitLab accounts together where they evidently belong to one
 * person, and leaves the rest as people with one account. Neither system
 * says who a person is in the other, so this goes by evidence, strongest
 * first: the same username; the Jira e-mail address naming the GitLab
 * username; the same name, when only one account on each side has it. A
 * wrong guess costs a click, since the usernames stay editable.
 */
export function matchPeople(
  jira: ReadonlyArray<JiraPerson>,
  gitlab: ReadonlyArray<GitlabPerson>
): PersonLookup[] {
  const pairs = new Map<JiraPerson, GitlabPerson>();
  const free = new Set(gitlab);
  const unpaired = () => jira.filter((account) => !pairs.has(account));

  const rules: Array<(j: JiraPerson, g: GitlabPerson) => boolean> = [
    (j, g) => same(j.username, g.username),
    (j, g) => {
      const local = localPart(j.email);
      return local !== null && same(local, g.username);
    },
    (j, g) => {
      const name = plainName(j.displayName);
      return (
        name !== "" &&
        plainName(g.displayName) === name &&
        // Two people can share a name: only an unambiguous one counts.
        unpaired().filter((other) => plainName(other.displayName) === name)
          .length === 1
      );
    },
  ];

  for (const rule of rules) {
    for (const account of unpaired()) {
      const candidates = [...free].filter((other) => rule(account, other));
      if (candidates.length !== 1) continue;
      pairs.set(account, candidates[0]!);
      free.delete(candidates[0]!);
    }
  }

  const account = ({ username, displayName, hasAvatar }: PersonAccount) => ({
    username,
    displayName,
    hasAvatar,
  });
  return [
    ...jira.map((person) => ({
      displayName: person.displayName,
      jira: account(person),
      gitlab: pairs.has(person) ? account(pairs.get(person)!) : null,
    })),
    ...[...free].map((person) => ({
      displayName: person.displayName,
      jira: null,
      gitlab: account(person),
    })),
  ].sort((a, b) =>
    a.displayName.localeCompare(b.displayName, undefined, {
      sensitivity: "base",
    })
  );
}
