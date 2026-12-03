import { FlaskConicalIcon } from "lucide-react";

import { Badge, Tooltip, TooltipContent, TooltipTrigger } from "@teamwise/ui";

import { useAppInfo } from "@/hooks/api/use-app-info";

/**
 * Always visible while the data is fake, so simulated numbers are never
 * mistaken for the real state of the team.
 */
export function ModeBadge() {
  const { data } = useAppInfo();
  if (data?.mode !== "simulated") return null;
  return (
    <Tooltip>
      <TooltipTrigger render={<Badge variant="warning" />}>
        <FlaskConicalIcon data-icon="inline-start" />
        Simulated data
      </TooltipTrigger>
      <TooltipContent className="max-w-64">
        Jira, GitLab and the LLM gateway are fake. Set INTEGRATION_MODE=live in
        .env and restart the backend to read the real systems.
      </TooltipContent>
    </Tooltip>
  );
}
