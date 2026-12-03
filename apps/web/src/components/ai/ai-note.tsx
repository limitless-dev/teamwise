import { SparklesIcon } from "lucide-react";

import type { AiNote } from "@teamwise/contracts";
import { cn } from "@teamwise/ui";

import { timeAgo } from "@/lib/format";

/**
 * Text a model wrote, shown as written, with the model's name and age so it
 * is never mistaken for something teamwise measured.
 */
export function AiNoteText({
  note,
  className,
}: {
  note: Pick<AiNote, "content" | "model" | "createdAt"> & {
    outdated?: boolean;
  };
  className?: string;
}) {
  return (
    <div className={cn("space-y-2", className)}>
      <div className="text-sm leading-relaxed break-words whitespace-pre-wrap">
        {note.content}
      </div>
      <p className="text-muted-foreground flex flex-wrap items-center gap-1.5 text-xs">
        <SparklesIcon aria-hidden className="size-3" />
        Written by {note.model}, {timeAgo(note.createdAt)}.
        {note.outdated ? (
          <span className="text-warning">The data has changed since.</span>
        ) : null}
      </p>
    </div>
  );
}
