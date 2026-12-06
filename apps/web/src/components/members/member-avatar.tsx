import type { ComponentProps } from "react";

import type { Member } from "@teamwise/contracts";
import { Avatar } from "@teamwise/ui";

import { avatarSources } from "@/lib/avatars";

/** A Member's face from GitLab or Jira, or their initials. */
export function MemberAvatar({
  member,
  ...props
}: Omit<ComponentProps<typeof Avatar>, "name" | "src"> & {
  member: Pick<Member, "displayName" | "jiraUsername" | "gitlabUsername">;
}) {
  return (
    <Avatar
      name={member.displayName}
      src={avatarSources({
        gitlab: member.gitlabUsername,
        jira: member.jiraUsername,
      })}
      {...props}
    />
  );
}
