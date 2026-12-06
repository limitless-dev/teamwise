import type { Author } from "@teamwise/contracts";

type KnownMember = {
  id: string;
  displayName: string;
  jiraUsername: string | null;
  gitlabUsername: string | null;
};

const BOT =
  /(^|[^a-z])(bot|ci|renovate|dependabot|jenkins|noreply|no-reply|gitlab-ci)([^a-z]|$)/i;

const same = (a: string | null, b: string) =>
  a !== null && a.toLowerCase() === b.toLowerCase();

/**
 * What teamwise would pick for an Author nobody has sorted: a Member whose
 * username or name they carry, or "ignored" for what looks like a bot. The
 * lead confirms; nothing is sorted on a guess.
 */
export function suggestStanding(
  author: { email: string; name: string },
  members: readonly KnownMember[]
): Author["suggestion"] {
  const local = author.email.split("@")[0] ?? "";
  const byUsername = members.find(
    (member) =>
      same(member.gitlabUsername, local) || same(member.jiraUsername, local)
  );
  if (byUsername) {
    return {
      standing: "member",
      memberId: byUsername.id,
      reason: `The address begins with ${byUsername.displayName}'s username.`,
    };
  }
  const byName = members.find((member) =>
    same(member.displayName, author.name)
  );
  if (byName) {
    return {
      standing: "member",
      memberId: byName.id,
      reason: `Has the same name as the Member ${byName.displayName}.`,
    };
  }
  if (BOT.test(author.name) || BOT.test(local)) {
    return {
      standing: "ignored",
      memberId: null,
      reason: "The name reads like a bot's.",
    };
  }
  return null;
}
