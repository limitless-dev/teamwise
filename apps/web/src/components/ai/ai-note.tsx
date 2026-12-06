import { SparklesIcon } from "lucide-react";

import type { AiNote } from "@teamwise/contracts";
import { cn } from "@teamwise/ui";

import { timeAgo } from "@/lib/format";

import { AiText } from "./ai-text";

/**
 * A note a model wrote, with the model's name and age under it so it is
 * never mistaken for something teamwise measured.
 */
export function AiNoteText({
  note,
  askedBy,
  className,
}: {
  note: Pick<AiNote, "content" | "references" | "model" | "createdAt"> & {
    outdated?: boolean;
  };
  /** Who asked for it, where a screen keeps notes from more than one asking. */
  askedBy?: string;
  className?: string;
}) {
  return (
    <div className={cn("space-y-4", className)}>
      <AiText content={note.content} references={note.references} />
      <p className="text-muted-foreground flex flex-wrap items-center gap-1.5 text-xs">
        <SparklesIcon aria-hidden className="size-3" />
        Written by {note.model}
        {askedBy ? ` for ${askedBy}` : ""}, {timeAgo(note.createdAt)}.
        {note.outdated ? (
          <span className="text-warning">The data has changed since.</span>
        ) : null}
      </p>
    </div>
  );
}
