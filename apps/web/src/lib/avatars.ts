import type { PersonSystem } from "@teamwise/contracts";

import { apiClient } from "@/lib/api/client";

/**
 * Where the backend serves a person's avatar from one system. It answers
 * "not found" for someone without one, and the Avatar shows initials.
 */
export const avatarUrl = (system: PersonSystem, username: string) =>
  `${apiClient.defaults.baseURL ?? ""}/avatars/${system}/${encodeURIComponent(username)}`;

/**
 * The avatars to try for someone, in order: GitLab's, then Jira's. A system
 * they have no username in, or that is known to have no avatar, is left out.
 */
export function avatarSources(usernames: {
  gitlab?: string | null;
  jira?: string | null;
}): Array<string> {
  return (["gitlab", "jira"] as const).flatMap((system) => {
    const username = usernames[system]?.trim();
    return username ? [avatarUrl(system, username)] : [];
  });
}
