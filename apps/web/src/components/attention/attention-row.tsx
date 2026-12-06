import { Fragment } from "react";
import { EyeOffIcon, UndoIcon } from "lucide-react";

import type { AttentionItem } from "@teamwise/contracts";
import {
  Avatar,
  Button,
  cn,
  StatusTag,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@teamwise/ui";

import { formatDateTime, timeAgo } from "@/lib/format";
import { useDismissal } from "@/hooks/api/use-dashboards";
import { useShownReference } from "@/hooks/use-shown-reference";
import { IssueActionsMenu } from "@/components/actions/issue-actions";
import { MergeRequestActionsMenu } from "@/components/actions/merge-request-actions";
import { ExternalLink } from "@/components/dashboard/markers";

import type { AttentionRow as Row } from "./attention-rows";
import { KIND_META } from "./kind-meta";

// On a wide list a row is a line of fixed columns, so the same thing is in
// the same place on every row: why, what, who, since when, and what can be
// done. A list that spans several Projects names the Project in a column of
// its own once there is room for one. Each further reason is a line of its
// own under the first, in the same columns. On a narrow list they stack.
const COLUMNS = {
  plain: "@3xl/attention:grid-cols-[9.5rem_minmax(0,1fr)_9rem_5.5rem_4.25rem]",
  withProject:
    "@3xl/attention:grid-cols-[9.5rem_minmax(0,1fr)_9rem_5.5rem_4.25rem] @5xl/attention:grid-cols-[9.5rem_minmax(0,1fr)_5rem_9rem_5.5rem_4.25rem]",
};
const COLUMN = {
  plain: {
    who: "@3xl/attention:col-start-3",
    when: "@3xl/attention:col-start-4",
    actions: "@3xl/attention:col-start-5",
  },
  withProject: {
    who: "@3xl/attention:col-start-3 @5xl/attention:col-start-4",
    when: "@3xl/attention:col-start-4 @5xl/attention:col-start-5",
    actions: "@3xl/attention:col-start-5 @5xl/attention:col-start-6",
  },
};

/** What a reason says for itself; something a person wrote is quoted. */
function reasonText(reason: AttentionItem): string | null {
  if (!reason.detail) return null;
  return reason.kind === "mention" ? `“${reason.detail}”` : reason.detail;
}

/** One subject that needs attention: why, what, who, since when, and what can be done. */
export function AttentionRow({
  row,
  showProject,
}: {
  row: Row;
  /** A column naming the Project, for a list that spans several. */
  showProject: boolean;
}) {
  const dismissal = useDismissal();
  const shown = useShownReference();
  const layout = showProject ? "withProject" : "plain";
  const dismissed = row.reasons.every((reason) => reason.dismissed);

  return (
    <li
      className={cn(
        "relative flex flex-wrap items-start gap-x-3 gap-y-1.5 px-4 py-3 @3xl/attention:grid",
        COLUMNS[layout],
        dismissed && "opacity-60"
      )}
    >
      {row.reasons.map((reason, index) => {
        const meta = KIND_META[reason.kind];
        const text = reasonText(reason);
        return (
          <Fragment key={reason.key}>
            <div
              className={cn(
                "basis-full @3xl/attention:col-start-1",
                // Room for the row's buttons, which sit over the first line.
                index === 0 && "pe-20 @3xl/attention:pe-0"
              )}
            >
              <StatusTag tone={meta.tone}>{meta.label}</StatusTag>
            </div>

            <div className="min-w-0 basis-full @3xl/attention:col-start-2">
              {index === 0 ? (
                <>
                  <div className="text-heading py-0.5 text-sm leading-5 font-medium text-pretty">
                    <ExternalLink href={row.url}>{row.title}</ExternalLink>
                  </div>
                  <p className="text-muted-foreground text-sm text-pretty">
                    {row.reference ? (
                      <span className="text-foreground/80 me-2 font-mono text-xs">
                        {shown(row.reference)}
                      </span>
                    ) : null}
                    {text}
                  </p>
                </>
              ) : (
                <p className="text-muted-foreground py-0.5 text-sm leading-5 text-pretty">
                  {text}
                </p>
              )}
            </div>

            {showProject && index === 0 && row.projectName ? (
              <div className="text-muted-foreground truncate text-sm leading-6 @3xl/attention:hidden @5xl/attention:col-start-3 @5xl/attention:block">
                {row.projectName}
              </div>
            ) : null}

            {reason.actor ? (
              <div
                className={cn(
                  "flex h-6 min-w-0 items-center gap-2 text-sm",
                  COLUMN[layout].who
                )}
              >
                <Avatar name={reason.actor} size="xs" />
                <span className="truncate">{reason.actor}</span>
              </div>
            ) : null}

            {reason.occurredAt ? (
              <time
                dateTime={reason.occurredAt}
                title={formatDateTime(reason.occurredAt)}
                className={cn(
                  "text-muted-foreground text-xs leading-6 whitespace-nowrap tabular-nums @3xl/attention:text-end",
                  COLUMN[layout].when
                )}
              >
                {timeAgo(reason.occurredAt)}
              </time>
            ) : null}

            {index === 0 ? (
              <div
                className={cn(
                  "absolute end-2 top-2 flex items-center justify-end gap-0.5 @3xl/attention:static @3xl/attention:-my-1",
                  COLUMN[layout].actions
                )}
              >
                {row.target?.type === "jira_issue" ? (
                  <IssueActionsMenu
                    issueKey={row.target.issueKey}
                    url={row.url}
                  />
                ) : row.target?.type === "merge_request" ? (
                  <MergeRequestActionsMenu target={row.target} url={row.url} />
                ) : null}
                <Tooltip>
                  <TooltipTrigger
                    render={
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={
                          dismissed
                            ? `Bring back: ${row.title}`
                            : `Put aside: ${row.title}`
                        }
                        onClick={() => {
                          dismissal.mutate({
                            keys: row.reasons.map((each) => each.key),
                            dismissed: !dismissed,
                          });
                        }}
                      />
                    }
                  >
                    {dismissed ? <UndoIcon /> : <EyeOffIcon />}
                  </TooltipTrigger>
                  <TooltipContent>
                    {dismissed ? "Bring back" : "Put aside"}
                  </TooltipContent>
                </Tooltip>
              </div>
            ) : null}
          </Fragment>
        );
      })}
    </li>
  );
}
