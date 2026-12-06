import type { PersonRef } from "@teamwise/contracts";

import { useIdentity } from "@/hooks/api/use-app-info";

/**
 * Names a person for a sentence, calling whoever is looking "you" (by the
 * usernames their tokens gave) and someone unknown "someone". `start` is
 * for the first word of a sentence.
 */
export function useNaming() {
  const identity = useIdentity();
  const mine = new Set(
    [identity.data?.gitlab, identity.data?.jira].flatMap((system) =>
      system?.status === "ok" ? [system.username] : []
    )
  );
  return (person: PersonRef | null, start = false) =>
    person === null
      ? start
        ? "Someone"
        : "someone"
      : mine.has(person.username)
        ? start
          ? "You"
          : "you"
        : person.name;
}
