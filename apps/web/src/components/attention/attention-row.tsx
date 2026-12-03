import { EyeOffIcon, UndoIcon } from "lucide-react";

import type { AttentionItem } from "@teamwise/contracts";
import {
  Button,
  cn,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@teamwise/ui";

import { timeAgo } from "@/lib/format";
import { useDismissal } from "@/hooks/api/use-dashboards";
import { IssueActionsMenu } from "@/components/actions/issue-actions";
import { MergeRequestActionsMenu } from "@/components/actions/merge-request-actions";
import { ExternalLink } from "@/components/dashboard/markers";

import { KIND_META } from "./kind-meta";

/** One thing that needs attention: what it is, why, and what can be done. */
export function AttentionRow({ item }: { item: AttentionItem }) {
  const dismissal = useDismissal();
  const meta = KIND_META[item.kind];
  const facts = [
    item.reference,
    item.projectName,
    item.actor,
    item.occurredAt ? timeAgo(item.occurredAt) : null,
  ].filter(Boolean);

  return (
    <li
      className={cn(
        "flex items-start gap-3 px-4 py-3",
        item.dismissed && "opacity-60"
      )}
    >
      <Tooltip>
        <TooltipTrigger
          render={<span className={cn("mt-0.5 shrink-0", meta.className)} />}
        >
          <meta.icon aria-hidden className="size-4" />
          <span className="sr-only">{meta.label}</span>
        </TooltipTrigger>
        <TooltipContent>{meta.label}</TooltipContent>
      </Tooltip>

      <div className="min-w-0 flex-1 space-y-0.5">
        <div className="text-sm font-medium text-pretty">
          <ExternalLink href={item.url}>{item.title}</ExternalLink>
        </div>
        {item.detail ? (
          <p className="text-muted-foreground text-sm text-pretty">
            {item.detail}
          </p>
        ) : null}
        <p className="text-muted-foreground flex flex-wrap gap-x-1.5 text-xs">
          <span className="text-foreground/80">{meta.label}</span>
          {facts.map((fact) => (
            <span key={fact}>· {fact}</span>
          ))}
        </p>
      </div>

      <div className="flex shrink-0 items-center gap-0.5">
        {item.target?.type === "jira_issue" ? (
          <IssueActionsMenu issueKey={item.target.issueKey} url={item.url} />
        ) : item.target?.type === "merge_request" ? (
          <MergeRequestActionsMenu target={item.target} url={item.url} />
        ) : null}
        <Tooltip>
          <TooltipTrigger
            render={
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label={
                  item.dismissed
                    ? `Bring back: ${item.title}`
                    : `Put aside: ${item.title}`
                }
                onClick={() => {
                  dismissal.mutate({
                    key: item.key,
                    dismissed: !item.dismissed,
                  });
                }}
              />
            }
          >
            {item.dismissed ? <UndoIcon /> : <EyeOffIcon />}
          </TooltipTrigger>
          <TooltipContent>
            {item.dismissed ? "Bring back" : "Put aside"}
          </TooltipContent>
        </Tooltip>
      </div>
    </li>
  );
}
