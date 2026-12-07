import { useMemo, useState } from "react";
import { ChevronDownIcon, RefreshCwIcon, SparklesIcon } from "lucide-react";

import type { ProjectSprints } from "@teamwise/contracts";
import {
  Badge,
  Button,
  cn,
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@teamwise/ui";

import { timeAgo } from "@/lib/format";
import {
  useAiStatus,
  useSprintRisks,
  useWriteSprintRisks,
} from "@/hooks/api/use-ai";

import { AiText } from "./ai-text";
import { RiskRegister } from "./risk-register";
import { activeSprints, issuesByKey, readRisks } from "./risks";
import { opening } from "./text";
import { WritingProgress, WritingStep } from "./writing-progress";

const REMEMBER = "teamwise.risk-notes.open";
const ABOUT =
  "A model's reading of the sprint below: what puts it at risk, and a next step for each. Written only when you ask.";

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
    // Without storage the notes simply start folded next time.
  }
}

/**
 * A model's notes on what puts one Project's sprint at risk, written on
 * request and kept. Like the briefing it is one line until opened, and the
 * browser remembers which way it was left. Opened, it is a register: the
 * risks in the model's order, each beside the issues it names as teamwise
 * collected them. While they are being written it shows what the model is
 * doing and its text as it comes, which becomes the register once it has
 * ended. Absent altogether when no LLM gateway is configured.
 */
export function RiskNotes({ project }: { project: ProjectSprints }) {
  const status = useAiStatus();
  const risks = useSprintRisks(project.projectId);
  const write = useWriteSprintRisks(project.projectId);
  const [open, setOpenState] = useState(readOpen);
  // Seen being written on this screen, so the register arrives in order.
  const [watched, setWatched] = useState(false);
  if (write.isWriting && !watched) setWatched(true);
  const fresh = watched && !write.isWriting;

  const note = risks.data;
  const reading = useMemo(
    () => (note ? readRisks(note.content) : null),
    [note]
  );
  const issues = useMemo(() => issuesByKey(project), [project]);
  const sprints = useMemo(() => activeSprints(project), [project]);

  if (!status.data?.configured) return null;

  const setOpen = (next: boolean) => {
    setOpenState(next);
    writeOpen(next);
    if (!next) setWatched(false);
  };
  const writeNow = () => {
    // The answer is what was asked for, so it is shown when it comes.
    setOpen(true);
    write.ask();
  };
  const label = (
    <>
      <span className="bg-tertiary-subtle text-tertiary flex size-7 shrink-0 items-center justify-center rounded-full">
        <SparklesIcon aria-hidden className="size-4" />
      </span>
      <span className="text-heading shrink-0 text-sm font-semibold">
        Risk notes
      </span>
    </>
  );

  // Nothing written yet: there is nothing to open, only something to ask for.
  if (!note && !write.isWriting && !write.error) {
    return (
      <section className="bg-card flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border px-4 py-2">
        <h3 className="flex items-center gap-3">{label}</h3>
        <span className="text-muted-foreground min-w-0 flex-1 basis-64 text-sm">
          {ABOUT}
        </span>
        <Button variant="outline" size="sm" onClick={writeNow}>
          <SparklesIcon data-icon="inline-start" />
          Write risk notes
        </Button>
      </section>
    );
  }

  const count = reading?.risks.length ?? 0;
  return (
    <Collapsible
      open={open}
      onOpenChange={setOpen}
      render={<section />}
      className="bg-card rounded-lg border"
    >
      <h3 className="flex">
        <CollapsibleTrigger className="group focus-visible:focus-ring-inset flex min-h-12 w-full items-center gap-3 rounded-lg px-4 py-2 text-start outline-none">
          {label}
          {count > 0 && !write.isWriting ? (
            <Badge variant="tertiary" className="tabular-nums">
              {count}
              <span className="sr-only"> {count === 1 ? "risk" : "risks"}</span>
            </Badge>
          ) : null}
          <span className="text-muted-foreground min-w-0 flex-1 truncate text-sm font-normal">
            {write.isWriting ? (
              // Opened, the steps are below; folded, this line is all there is.
              open ? (
                "Being written"
              ) : (
                <WritingStep writing={write.writing} />
              )
            ) : open || !note ? (
              ABOUT
            ) : (
              opening(note.content)
            )}
          </span>
          {note && !write.isWriting ? (
            <span className="text-muted-foreground hidden shrink-0 text-xs font-normal sm:inline">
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
      </h3>
      <CollapsibleContent>
        <div className="border-t px-4 pt-6 pb-5">
          {write.isWriting ? (
            <WritingProgress writing={write.writing} />
          ) : (
            <>
              {write.error ? (
                <p
                  role="alert"
                  className={cn("text-destructive text-sm", note && "mb-5")}
                >
                  {write.error}
                </p>
              ) : null}
              {!note ? null : reading ? (
                <RiskRegister
                  reading={reading}
                  references={note.references}
                  issues={issues}
                  sprints={sprints}
                  fresh={fresh}
                />
              ) : (
                // Not the shape that was asked for: it still reads as text.
                <AiText
                  content={note.content}
                  references={note.references}
                  className="max-w-prose"
                />
              )}
            </>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t px-4 py-3">
          <p className="text-muted-foreground flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1 text-xs">
            {write.isWriting ? (
              "A model is reading the sprint. It goes on writing if you leave this page, and nothing is sent to Jira."
            ) : note ? (
              <>
                <SparklesIcon aria-hidden className="size-3 shrink-0" />
                <span>
                  Written by {note.model}, {timeAgo(note.createdAt)}.
                </span>
                {note.outdated ? (
                  <span className="text-warning">
                    The data has changed since.
                  </span>
                ) : null}
                {count > 0 ? (
                  <span>
                    {count === 1
                      ? "The risk is the model's; the issues beside it are shown as they are now."
                      : "The risks are the model's; the issues beside them are shown as they are now."}
                  </span>
                ) : null}
              </>
            ) : null}
          </p>
          <Button
            variant="outline"
            size="sm"
            disabled={write.isWriting}
            onClick={writeNow}
          >
            <RefreshCwIcon data-icon="inline-start" />
            {note ? "Write them again" : "Write risk notes"}
          </Button>
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}
