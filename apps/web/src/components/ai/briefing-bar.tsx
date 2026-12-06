import { useState } from "react";
import { ChevronDownIcon, RefreshCwIcon, SparklesIcon } from "lucide-react";

import {
  Button,
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  Skeleton,
} from "@teamwise/ui";

import { errorMessage } from "@/lib/api/client";
import { timeAgo } from "@/lib/format";
import { useAiStatus, useBriefing, useWriteBriefing } from "@/hooks/api/use-ai";

import { AiNoteText } from "./ai-note";
import { opening } from "./text";

const REMEMBER = "teamwise.briefing.open";

function readOpen(): boolean {
  try {
    return localStorage.getItem(REMEMBER) === "yes";
  } catch {
    return false;
  }
}

function writeOpen(open: boolean) {
  try {
    localStorage.setItem(REMEMBER, open ? "yes" : "no");
  } catch {
    // Without storage the bar simply starts closed next time.
  }
}

/**
 * The day's briefing, written by a model on request and kept until asked
 * for again. It is one line until opened, so it never stands between the
 * lead and the list it describes; the browser remembers which way it was
 * left. Absent altogether when no LLM gateway is configured.
 */
export function BriefingBar() {
  const status = useAiStatus();
  const briefing = useBriefing();
  const write = useWriteBriefing();
  const [open, setOpenState] = useState(readOpen);

  if (!status.data?.configured) return null;
  const note = briefing.data;
  const setOpen = (next: boolean) => {
    setOpenState(next);
    writeOpen(next);
  };
  const writeNow = () => {
    // The answer is what was asked for, so it is shown when it comes.
    setOpen(true);
    write.mutate();
  };
  const label = (
    <>
      <SparklesIcon aria-hidden className="text-tertiary size-4 shrink-0" />
      <span className="text-heading shrink-0 text-sm font-semibold">
        Briefing
      </span>
    </>
  );

  // Nothing written yet: there is nothing to open, only something to ask for.
  if (!note && !write.isPending && !write.isError) {
    return (
      <div className="bg-card flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border px-4 py-2">
        {label}
        <span className="text-muted-foreground min-w-0 flex-1 basis-48 text-sm">
          A model&apos;s reading of this list. Written only when you ask.
        </span>
        <Button variant="outline" size="sm" onClick={writeNow}>
          <SparklesIcon data-icon="inline-start" />
          Write today&apos;s briefing
        </Button>
      </div>
    );
  }

  return (
    <Collapsible
      open={open}
      onOpenChange={setOpen}
      className="bg-card rounded-lg border"
    >
      <CollapsibleTrigger className="group focus-visible:focus-ring-inset flex min-h-12 w-full items-center gap-3 rounded-lg px-4 py-2 text-start outline-none">
        {label}
        <span className="text-muted-foreground min-w-0 flex-1 truncate text-sm">
          {write.isPending
            ? "Writing…"
            : open || !note
              ? "A model's reading of this list. Written only when you ask."
              : opening(note.content)}
        </span>
        {note && !write.isPending ? (
          <span className="text-muted-foreground hidden shrink-0 text-xs sm:inline">
            {note.outdated ? (
              <span className="text-warning">The data has changed since</span>
            ) : (
              `Written ${timeAgo(note.createdAt)}`
            )}
          </span>
        ) : null}
        <ChevronDownIcon
          aria-hidden
          className="text-muted-foreground size-4 shrink-0 transition-transform duration-200 group-data-[panel-open]:rotate-180"
        />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <div className="flex flex-col items-start gap-4 border-t px-4 py-4">
          {write.isPending ? (
            <div className="w-full max-w-prose space-y-2">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-5/6" />
              <Skeleton className="h-4 w-2/3" />
            </div>
          ) : (
            <>
              {write.isError ? (
                <p role="alert" className="text-destructive text-sm">
                  {errorMessage(write.error)}
                </p>
              ) : null}
              {note ? <AiNoteText note={note} className="max-w-prose" /> : null}
            </>
          )}
          <Button
            variant="outline"
            size="sm"
            disabled={write.isPending}
            onClick={writeNow}
          >
            <RefreshCwIcon data-icon="inline-start" />
            {note ? "Write it again" : "Write today's briefing"}
          </Button>
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}
