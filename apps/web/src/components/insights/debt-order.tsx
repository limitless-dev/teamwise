import { RefreshCwIcon, SparklesIcon } from "lucide-react";

import type { RepositoryDebt } from "@teamwise/contracts";
import { Button } from "@teamwise/ui";

import { timeAgo } from "@/lib/format";
import { useWriteDebtOrder } from "@/hooks/api/use-ai";
import { AiNoteText } from "@/components/ai/ai-note";
import { AiText } from "@/components/ai/ai-text";
import { WritingProgress } from "@/components/ai/writing-progress";

import type { useModelOrder } from "./model-order";

/**
 * What a model makes of a Repository's debt: asked for on a click, kept, and
 * signed with the model's name so it is never taken for teamwise's own
 * figures. Its place for each file is shown in the table below. Absent
 * altogether when no LLM gateway is configured.
 */
export function DebtOrder({
  repository,
  order,
}: {
  repository: RepositoryDebt;
  order: ReturnType<typeof useModelOrder>;
}) {
  const write = useWriteDebtOrder(repository.repositoryId);
  const { configured, note, reading } = order;
  const hasOpen = repository.findings.some(
    (finding) => finding.state === "open"
  );
  if (!configured || (!note && !hasOpen)) return null;

  return (
    <section className="flex flex-col gap-3 border-t px-(--card-spacing) pt-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h4 className="flex items-center gap-3">
          <span className="bg-tertiary-subtle text-tertiary flex size-7 shrink-0 items-center justify-center rounded-full">
            <SparklesIcon aria-hidden className="size-4" />
          </span>
          <span className="text-heading text-sm font-semibold">
            A model&apos;s order
          </span>
        </h4>
        <span className="text-muted-foreground min-w-0 flex-1 basis-64 text-sm">
          {note
            ? "Which files a model would pay down first, from the figures and the beginning of each file. The table keeps teamwise's own order until you sort by Model."
            : "Ask a model which of the open Findings to pay down first, and why. It reads the figures and the beginning of each file."}
        </span>
        <Button
          variant="outline"
          size="sm"
          disabled={write.isWriting || !hasOpen}
          onClick={() => {
            write.ask();
          }}
        >
          {note ? (
            <RefreshCwIcon data-icon="inline-start" />
          ) : (
            <SparklesIcon data-icon="inline-start" />
          )}
          {write.isWriting
            ? "Being written…"
            : note
              ? "Ask again"
              : "Ask a model"}
        </Button>
      </div>
      {write.error && !write.isWriting ? (
        <p role="alert" className="text-destructive text-sm">
          {write.error}
        </p>
      ) : null}
      {write.isWriting ? (
        // The order it is writing; the table takes it up once it has ended.
        <WritingProgress writing={write.writing} />
      ) : note && reading ? (
        <div className="space-y-2">
          {reading.verdict ? (
            <AiText content={reading.verdict} references={note.references} />
          ) : null}
          <p className="text-muted-foreground flex flex-wrap items-center gap-1.5 text-xs">
            <SparklesIcon aria-hidden className="size-3" />
            Written by {note.model}, {timeAgo(note.createdAt)}.
            {note.outdated ? (
              <span className="text-warning">
                The open Findings have changed since.
              </span>
            ) : null}
          </p>
        </div>
      ) : note ? (
        // Not the shape asked for: still worth reading, as it came.
        <AiNoteText note={note} />
      ) : null}
    </section>
  );
}
