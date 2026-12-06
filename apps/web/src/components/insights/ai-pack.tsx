import { CopyIcon, RefreshCwIcon, SparklesIcon } from "lucide-react";
import { toast } from "sonner";

import type { AiNote } from "@teamwise/contracts";
import { Button, Skeleton } from "@teamwise/ui";

import { errorMessage } from "@/lib/api/client";
import { AiNoteText } from "@/components/ai/ai-note";

/**
 * Something a model writes for the lead to take elsewhere: asked for on a
 * click, kept until asked for again, signed with the model's name, and
 * copied out as the text it is. Nothing here sends it anywhere.
 */
export function AiPack({
  note,
  loading,
  writing,
  error,
  about,
  askLabel,
  onWrite,
}: {
  note: AiNote | null | undefined;
  /** The stored note is still being read. */
  loading: boolean;
  writing: boolean;
  error: unknown;
  /** What will be written, said before there is anything. */
  about: string;
  askLabel: string;
  onWrite: () => void;
}) {
  const copy = () => {
    if (!note) return;
    navigator.clipboard.writeText(note.content).then(
      () => toast.success("Copied as text."),
      () => toast.error("The browser did not allow copying.")
    );
  };

  return (
    <div className="flex flex-col gap-4">
      {loading || writing ? (
        <div className="flex flex-col gap-2" aria-busy>
          <Skeleton className="h-5 w-3/4" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-5/6" />
        </div>
      ) : note ? (
        <AiNoteText note={note} />
      ) : (
        <p className="text-muted-foreground text-sm">{about}</p>
      )}
      {error ? (
        <p role="alert" className="text-destructive text-sm">
          {errorMessage(error)}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant={note ? "outline" : "default"}
          size="sm"
          disabled={writing || loading}
          onClick={onWrite}
        >
          {note ? (
            <RefreshCwIcon data-icon="inline-start" />
          ) : (
            <SparklesIcon data-icon="inline-start" />
          )}
          {writing ? "Writing…" : note ? "Write it again" : askLabel}
        </Button>
        {note && !writing ? (
          <Button variant="outline" size="sm" onClick={copy}>
            <CopyIcon data-icon="inline-start" />
            Copy
          </Button>
        ) : null}
      </div>
    </div>
  );
}
