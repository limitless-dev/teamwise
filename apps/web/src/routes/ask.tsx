import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { SendIcon, SparklesIcon, Trash2Icon } from "lucide-react";

import type { AskMessage } from "@teamwise/contracts";
import {
  Button,
  cn,
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  Spinner,
  Textarea,
} from "@teamwise/ui";

import { errorMessage } from "@/lib/api/client";
import { aiStatusQueryOptions, useAiStatus, useAsk } from "@/hooks/api/use-ai";
import { Page } from "@/components/layout/page";

type Turn = AskMessage & {
  /** Only on answers: which model wrote it and what it looked up. */
  model?: string;
  consulted?: Array<string>;
};

const SUGGESTIONS = [
  "What should I look at first today?",
  "What is waiting to be promoted, and for how long?",
  "Who is carrying the most this sprint?",
  "Which vulnerabilities are still open?",
];

function AskPage() {
  const status = useAiStatus();
  const ask = useAsk();
  const [turns, setTurns] = useState<Array<Turn>>([]);
  const [question, setQuestion] = useState("");
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [turns.length, ask.isPending]);

  const send = (text: string) => {
    const content = text.trim();
    if (!content || ask.isPending) return;
    const next: Array<Turn> = [...turns, { role: "user", content }];
    setTurns(next);
    setQuestion("");
    ask.mutate(
      next.map(({ role, content: said }) => ({ role, content: said })),
      {
        onSuccess: (answer) => {
          setTurns((current) => [
            ...current,
            {
              role: "assistant",
              content: answer.content,
              model: answer.model,
              consulted: answer.consulted,
            },
          ]);
        },
      }
    );
  };

  if (status.data && !status.data.configured) {
    return (
      <Page title="Ask">
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <SparklesIcon />
            </EmptyMedia>
            <EmptyTitle>AI is switched off</EmptyTitle>
            <EmptyDescription>
              Set LLM_BASE_URL and LLM_API_KEY in .env to the company&apos;s LLM
              gateway, then restart the backend.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button variant="outline" render={<Link to="/settings/ai" />}>
              AI settings
            </Button>
          </EmptyContent>
        </Empty>
      </Page>
    );
  }

  return (
    <Page
      title="Ask"
      description="Ask about your Projects in plain language. The model reads what teamwise has collected and can search Jira; it cannot change anything."
      actions={
        turns.length > 0 ? (
          <Button
            variant="outline"
            size="sm"
            disabled={ask.isPending}
            onClick={() => {
              setTurns([]);
              ask.reset();
            }}
          >
            <Trash2Icon data-icon="inline-start" />
            Start over
          </Button>
        ) : null
      }
      className="max-w-3xl"
    >
      {turns.length === 0 ? (
        <div className="space-y-2">
          <p className="text-muted-foreground text-sm">For example:</p>
          <div className="flex flex-wrap gap-2">
            {SUGGESTIONS.map((suggestion) => (
              <Button
                key={suggestion}
                variant="outline"
                size="sm"
                className="h-auto py-1.5 text-start whitespace-normal"
                onClick={() => {
                  send(suggestion);
                }}
              >
                {suggestion}
              </Button>
            ))}
          </div>
        </div>
      ) : (
        <ol className="space-y-4" aria-live="polite">
          {turns.map((turn, index) => (
            // Turns are only ever appended, so the position is a stable key.
            <li
              key={index}
              className={cn(
                "flex",
                turn.role === "user" ? "justify-end" : "justify-start"
              )}
            >
              <div
                className={cn(
                  "max-w-[85%] space-y-1.5 rounded-md px-3.5 py-2.5 text-sm",
                  turn.role === "user"
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted"
                )}
              >
                <div className="leading-relaxed break-words whitespace-pre-wrap">
                  {turn.content}
                </div>
                {turn.role === "assistant" ? (
                  <p className="text-muted-foreground text-xs">
                    {turn.model}
                    {turn.consulted && turn.consulted.length > 0
                      ? ` · looked at: ${turn.consulted.join(", ")}`
                      : " · answered from the overview"}
                  </p>
                ) : null}
              </div>
            </li>
          ))}
          {ask.isPending ? (
            <li className="text-muted-foreground flex items-center gap-2 text-sm">
              <Spinner className="size-3.5" />
              Reading and thinking…
            </li>
          ) : null}
        </ol>
      )}

      {ask.isError ? (
        <p role="alert" className="text-destructive text-sm">
          {errorMessage(ask.error)}
        </p>
      ) : null}

      <form
        className="bg-background sticky bottom-0 flex items-end gap-2 pt-2 pb-4"
        onSubmit={(event) => {
          event.preventDefault();
          send(question);
        }}
      >
        <Textarea
          value={question}
          rows={2}
          aria-label="Your question"
          placeholder="Ask about sprints, Merge Requests, Environments, Releases…"
          className="min-h-0 resize-none"
          onChange={(event) => {
            setQuestion(event.target.value);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              send(question);
            }
          }}
        />
        <Button type="submit" disabled={!question.trim() || ask.isPending}>
          <SendIcon data-icon="inline-start" />
          Ask
        </Button>
      </form>
      <div ref={end} />
    </Page>
  );
}

export const Route = createFileRoute("/ask")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(aiStatusQueryOptions()),
  component: AskPage,
});
