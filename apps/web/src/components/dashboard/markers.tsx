import type { ReactNode } from "react";

import type { IssueDirectory, StatusCategory } from "@teamwise/contracts";
import {
  Avatar,
  Badge,
  cn,
  StatusTag,
  Tooltip,
  TooltipContent,
  TooltipTrigger,
  type StatusTagProps,
} from "@teamwise/ui";

type Tone = NonNullable<StatusTagProps["tone"]>;

const PIPELINE: Record<string, { label: string; tone: Tone }> = {
  success: { label: "Passed", tone: "success" },
  failed: { label: "Failed", tone: "destructive" },
  running: { label: "Running", tone: "info" },
  pending: { label: "Waiting to run", tone: "warning" },
  canceled: { label: "Cancelled", tone: "neutral" },
};

/**
 * What the latest pipeline on a branch said. A passed pipeline is not proof
 * of what is deployed, so this never says "deployed".
 */
export function PipelineStatus({
  status,
  url,
  showLabel = true,
  quiet = false,
  className,
}: {
  /** GitLab's own status word, or null when the branch has no pipeline. */
  status: string | null;
  url?: string | null;
  showLabel?: boolean;
  /** The dot and the label without the tinted pill, for a busy row. */
  quiet?: boolean;
  className?: string;
}) {
  const meta: { label: string; tone: Tone } = status
    ? (PIPELINE[status] ?? {
        label: status.replace(/_/g, " "),
        tone: "neutral",
      })
    : { label: "No pipeline", tone: "neutral" };
  const content = (
    <StatusTag
      tone={meta.tone}
      variant={showLabel && !quiet ? "subtle" : "ghost"}
      className={className}
    >
      {showLabel ? (
        meta.label
      ) : (
        <span className="sr-only">Pipeline: {meta.label}</span>
      )}
    </StatusTag>
  );
  return url ? (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className="inline-flex rounded-full hover:underline"
      title={`Pipeline: ${meta.label}. Opens in GitLab.`}
    >
      {content}
    </a>
  ) : (
    content
  );
}

const CATEGORY_DOT: Record<StatusCategory, string> = {
  todo: "bg-muted-foreground/40",
  in_progress: "bg-info-solid",
  done: "bg-success-solid",
};

const CATEGORY_TONE: Record<StatusCategory, Tone> = {
  todo: "neutral",
  in_progress: "info",
  done: "success",
};

/** A Jira status with a dot for the category it falls under. */
export function IssueStatus({
  status,
  category,
  className,
}: {
  status: string;
  category: StatusCategory | null;
  className?: string;
}) {
  return (
    <StatusTag
      variant="ghost"
      tone={category ? CATEGORY_TONE[category] : "neutral"}
      className={className}
    >
      {status}
    </StatusTag>
  );
}

/**
 * A Jira issue key found in a commit or Merge Request. With details from
 * Jira it links there and shows the summary and status on hover; without,
 * it is shown as plain text.
 */
export function IssueKeyChip({
  issueKey,
  issues,
}: {
  issueKey: string;
  issues: IssueDirectory;
}) {
  const issue = issues[issueKey];
  if (!issue) {
    return (
      <Badge variant="secondary" className="font-mono">
        {issueKey}
      </Badge>
    );
  }
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <a
            href={issue.url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex"
          />
        }
      >
        <Badge variant="secondary" className="gap-1.5 font-mono">
          <span
            aria-hidden
            className={cn(
              "size-1.5 rounded-full",
              issue.statusCategory
                ? CATEGORY_DOT[issue.statusCategory]
                : "bg-muted-foreground/40"
            )}
          />
          {issueKey}
        </Badge>
      </TooltipTrigger>
      <TooltipContent className="max-w-xs">
        <div className="font-medium">{issue.summary}</div>
        <div className="opacity-80">
          {[issue.status, issue.assignee ?? "Unassigned"]
            .filter(Boolean)
            .join(" · ")}
        </div>
      </TooltipContent>
    </Tooltip>
  );
}

/** A row of issue keys, capped, with the rest counted. */
export function IssueKeys({
  keys,
  issues,
  max = 6,
}: {
  keys: Array<string>;
  issues: IssueDirectory;
  max?: number;
}) {
  if (keys.length === 0) return null;
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {keys.slice(0, max).map((key) => (
        <IssueKeyChip key={key} issueKey={key} issues={issues} />
      ))}
      {keys.length > max ? (
        <span className="text-muted-foreground text-xs">
          +{keys.length - max} more
        </span>
      ) : null}
    </span>
  );
}

/** A person's name with their initials beside it. */
export function Person({
  name,
  className,
}: {
  name: string;
  className?: string;
}) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <Avatar name={name} size="xs" />
      {name}
    </span>
  );
}

/** A link that opens in Jira or GitLab, in a new tab. */
export function ExternalLink({
  href,
  children,
  className,
}: {
  href: string | null;
  children: ReactNode;
  className?: string;
}) {
  if (!href) return <span className={className}>{children}</span>;
  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className={cn("underline-offset-4 hover:underline", className)}
    >
      {children}
    </a>
  );
}

/** A section heading for one Project on a dashboard that lists several. */
export function ProjectHeading({ name }: { name: string }) {
  return (
    <h2 className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
      {name}
    </h2>
  );
}
