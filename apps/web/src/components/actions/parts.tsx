import { useState, type ReactNode } from "react";
import { CircleAlertIcon, CircleCheckIcon, SparklesIcon } from "lucide-react";

import type { ActionTarget, JiraBulkResult } from "@teamwise/contracts";
import { Button, Input, Spinner } from "@teamwise/ui";

import { plural } from "@/lib/format";
import { useAiStatus, useDraftComment } from "@/hooks/api/use-ai";
import { useTaking } from "@/hooks/api/use-writings";
import { WritingProgress } from "@/components/ai/writing-progress";

/**
 * Shows exactly what is about to be sent to Jira or GitLab, and as whom.
 * Every write passes through one of these before it can be confirmed.
 */
export function SendPreview({
  heading,
  sender,
  children,
}: {
  /** What will happen, e.g. "This comment will be posted on ATLAS-143". */
  heading: ReactNode;
  /** Whose name it will carry. */
  sender: string | null;
  children?: ReactNode;
}) {
  return (
    <div className="space-y-2 text-sm">
      <p>
        {heading}
        {sender ? (
          <>
            {" "}
            as <span className="font-medium">{sender}</span>
          </>
        ) : null}
        .
      </p>
      {children ? (
        <div className="bg-muted/50 max-h-64 overflow-y-auto rounded-md border p-3 break-words whitespace-pre-wrap">
          {children}
        </div>
      ) : null}
    </div>
  );
}

/** One line of a bulk preview: an issue and what will happen to it. */
export interface Line {
  key: string;
  summary: string;
  /** What changes, e.g. "Omar Rahman → Nora Haddad". */
  change: ReactNode;
  /** Why this issue will be left out, when it will be. */
  skipped?: string;
}

export function Lines({ lines }: { lines: Array<Line> }) {
  return (
    <ul className="divide-y rounded-md border text-sm">
      {lines.map((line) => (
        <li
          key={line.key}
          className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 px-3 py-2"
        >
          <span className="font-mono text-xs">{line.key}</span>
          <span className="text-muted-foreground min-w-0 flex-1 truncate">
            {line.summary}
          </span>
          <span
            className={
              line.skipped ? "text-warning basis-full text-xs" : "basis-full"
            }
          >
            {line.skipped ?? line.change}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** What came of a bulk change, shown when part of it was refused. */
export function Results({ results }: { results: JiraBulkResult["results"] }) {
  const failed = results.filter((result) => !result.succeeded);
  return (
    <div className="space-y-3 text-sm">
      <p>
        {plural(results.length - failed.length, "issue")} changed.{" "}
        <span className="text-destructive font-medium">
          {plural(failed.length, "issue")} could not be.
        </span>
      </p>
      <ul className="divide-y rounded-md border">
        {results.map((result) => (
          <li key={result.issueKey} className="flex gap-2 px-3 py-2">
            {result.succeeded ? (
              <CircleCheckIcon
                aria-hidden
                className="text-success mt-0.5 size-4 shrink-0"
              />
            ) : (
              <CircleAlertIcon
                aria-hidden
                className="text-destructive mt-0.5 size-4 shrink-0"
              />
            )}
            <span className="min-w-0">
              <span className="font-mono text-xs">{result.issueKey}</span>{" "}
              {result.succeeded ? result.summary : "Not changed"}
              {result.error ? (
                <span className="text-muted-foreground block text-xs break-words">
                  {result.error}
                </span>
              ) : null}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Asks the model for a draft comment. The draft only fills the text box:
 * the lead reads it, changes it and sends it themselves. It is shown as it
 * is written, and one asked for before the dialog was closed is found
 * again, written or still under way, when the dialog opens on the same
 * issue or Merge Request.
 */
export function AiDraftHelper({
  target,
  onDraft,
}: {
  target: ActionTarget;
  onDraft: (body: string) => void;
}) {
  const status = useAiStatus();
  const draft = useDraftComment(target);
  const [intent, setIntent] = useState("");
  const [draftedBy, setDraftedBy] = useState<string | null>(null);
  useTaking(draft.ended, ({ comment }) => {
    if (!comment) return;
    onDraft(comment.body);
    setDraftedBy(comment.model);
  });

  if (!status.data?.configured) return null;

  const ask = () => {
    if (!intent.trim() || draft.isWriting) return;
    draft.ask(intent);
  };

  return (
    <div className="space-y-1.5">
      <div className="flex gap-2">
        <Input
          value={intent}
          aria-label="What the comment should say, for an AI draft"
          placeholder="Or describe it, for an AI draft"
          onChange={(event) => {
            setIntent(event.target.value);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              ask();
            }
          }}
        />
        <Button
          type="button"
          variant="outline"
          disabled={!intent.trim() || draft.isWriting}
          onClick={ask}
        >
          {draft.isWriting ? (
            <Spinner data-icon="inline-start" />
          ) : (
            <SparklesIcon data-icon="inline-start" />
          )}
          Draft
        </Button>
      </div>
      {draft.isWriting ? (
        <WritingProgress
          brief
          plain
          writing={draft.writing}
          className="gap-2 pt-1"
        />
      ) : draft.error ? (
        <p role="alert" className="text-destructive text-xs">
          {draft.error}
        </p>
      ) : (
        <p className="text-muted-foreground text-xs">
          {draftedBy
            ? `Drafted by ${draftedBy}, above. Nothing is sent until you post it.`
            : "A draft replaces the text above. Nothing is sent until you post it."}
        </p>
      )}
    </div>
  );
}
