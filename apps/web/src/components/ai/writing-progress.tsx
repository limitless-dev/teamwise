import { useEffect, useState } from "react";
import { CheckIcon } from "lucide-react";

import type { Writing } from "@teamwise/contracts";
import { cn, Spinner } from "@teamwise/ui";

import { formatSeconds } from "@/lib/format";

import { AiText } from "./ai-text";

/** Seconds since `at`, counted for as long as it is shown. */
function useSecondsSince(at: string | undefined): number | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = setInterval(() => {
      setNow(Date.now());
    }, 1000);
    return () => {
      clearInterval(tick);
    };
  }, []);
  return at ? Math.max(0, Math.floor((now - Date.parse(at)) / 1000)) : null;
}

/** What is being done now, with how long it has been at it. */
function Current({ label, since }: { label: string; since?: string }) {
  const seconds = useSecondsSince(since);
  return (
    <>
      <Spinner aria-hidden className="size-3.5 shrink-0" />
      <span className="min-w-0">
        {label}…
        {seconds !== null && seconds >= 2 ? (
          <span className="text-muted-foreground tabular-nums">
            {" "}
            {formatSeconds(seconds)}
          </span>
        ) : null}
      </span>
    </>
  );
}

/**
 * The one line that says a Writing is under way: what is being done now and
 * for how long. For where there is no room for more.
 */
export function WritingStep({
  writing,
  starting = "Starting",
  className,
}: {
  writing: Writing | undefined;
  /** Said from the click until the backend has answered it. */
  starting?: string;
  className?: string;
}) {
  const step = writing?.steps.at(-1);
  return (
    <span
      role="status"
      className={cn("inline-flex min-w-0 items-center gap-2", className)}
    >
      <Current label={step?.label ?? starting} since={step?.at} />
    </span>
  );
}

/**
 * A model at work, in place of the text it is writing: every step taken so
 * far with the one under way last, what the model is thinking while it has
 * not begun to answer, and then the answer as far as it is written. It says
 * that something is coming and how far along it is; the text it shows is
 * the model's and unfinished, and is replaced by the kept one when it ends.
 */
export function WritingProgress({
  writing,
  starting,
  brief = false,
  plain = false,
  className,
}: {
  writing: Writing | undefined;
  starting?: string;
  /** Only the step under way, for where there is little room. */
  brief?: boolean;
  /** The text is plain sentences for a text box, not what `AiText` draws. */
  plain?: boolean;
  className?: string;
}) {
  const steps = writing?.steps ?? [];
  const done = brief ? [] : steps.slice(0, -1);
  const current = steps.at(-1);
  return (
    <div className={cn("flex flex-col gap-4", className)} aria-busy>
      <ol role="status" className="flex flex-col gap-1.5 text-sm">
        {done.map((step) => (
          <li
            key={step.at + step.label}
            className="text-muted-foreground flex items-center gap-2"
          >
            <CheckIcon aria-hidden className="size-3.5 shrink-0" />
            <span className="min-w-0">{step.label}</span>
          </li>
        ))}
        <li className="flex items-center gap-2">
          <Current
            label={current?.label ?? starting ?? "Starting"}
            since={current?.at}
          />
        </li>
      </ol>
      {writing?.text ? (
        // In the measure the kept text will have, so nothing moves when it
        // takes this one's place.
        <div className="max-w-prose">
          {plain ? (
            <p className="text-muted-foreground text-sm break-words whitespace-pre-wrap">
              {writing.text}
            </p>
          ) : (
            <AiText content={writing.text} references={[]} />
          )}
        </div>
      ) : writing?.thinking ? (
        // Only where the thinking has got to: it is the model talking to
        // itself, shown as proof of life, not as something to read through.
        <div className="border-border max-w-prose border-s-2 ps-3">
          <p className="text-muted-foreground flex max-h-[4.5rem] flex-col justify-end overflow-hidden text-xs leading-6 break-words italic">
            <span>{writing.thinking}</span>
          </p>
        </div>
      ) : null}
    </div>
  );
}
