import { useState, type ReactNode } from "react";
import { SparklesIcon } from "lucide-react";

import type { ActionTarget } from "@teamwise/contracts";
import { Button, Input, Spinner } from "@teamwise/ui";

import { errorMessage } from "@/lib/api/client";
import { useAiStatus, useDraftComment } from "@/hooks/api/use-ai";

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

/**
 * Asks the model for a draft comment. The draft only fills the text box:
 * the lead reads it, changes it and sends it themselves.
 */
export function AiDraftHelper({
  target,
  onDraft,
}: {
  target: ActionTarget;
  onDraft: (body: string) => void;
}) {
  const status = useAiStatus();
  const draft = useDraftComment();
  const [intent, setIntent] = useState("");

  if (!status.data?.configured) return null;

  const ask = () => {
    if (!intent.trim() || draft.isPending) return;
    draft.mutate(
      { target, intent },
      {
        onSuccess: (result) => {
          onDraft(result.body);
        },
      }
    );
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
          disabled={!intent.trim() || draft.isPending}
          onClick={ask}
        >
          {draft.isPending ? (
            <Spinner data-icon="inline-start" />
          ) : (
            <SparklesIcon data-icon="inline-start" />
          )}
          Draft
        </Button>
      </div>
      {draft.isError ? (
        <p role="alert" className="text-destructive text-xs">
          {errorMessage(draft.error)}
        </p>
      ) : (
        <p className="text-muted-foreground text-xs">
          A draft replaces the text above. Nothing is sent until you post it.
        </p>
      )}
    </div>
  );
}
