import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { SendIcon, SparklesIcon, Trash2Icon } from "lucide-react";

import {
  Button,
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  Textarea,
} from "@teamwise/ui";

import { aiStatusQueryOptions, useAiStatus, useAsk } from "@/hooks/api/use-ai";
import { useTaking } from "@/hooks/api/use-writings";
import { AiText } from "@/components/ai/ai-text";
import {
  newConversation,
  readConversation,
  writeConversation,
  type Conversation,
  type Turn,
} from "@/components/ai/conversation";
import { WritingProgress } from "@/components/ai/writing-progress";
import { Page } from "@/components/layout/page";

const SUGGESTIONS = [
  "What should I look at first today?",
  "What is waiting to be deployed, and for how long?",
  "Who is carrying the most this sprint?",
  "Which vulnerabilities are still open?",
];

function AskPage() {
  const status = useAiStatus();
  // Kept by the browser tab, so leaving the page does not start it over.
  const [conversation, setConversationState] =
    useState<Conversation>(readConversation);
  const { turns } = conversation;
  const ask = useAsk(conversation.id);
  const [question, setQuestion] = useState("");
  const end = useRef<HTMLDivElement>(null);

  const setConversation = (next: Conversation) => {
    setConversationState(next);
    writeConversation(next);
  };
  // The answer may have been written while the page was closed.
  useTaking(ask.ended, ({ answer }) => {
    if (!answer) return;
    setConversation({
      ...conversation,
      turns: [...turns, { role: "assistant", ...answer }],
    });
  });

  const written = ask.writing?.text.length ?? 0;
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end", behavior: "smooth" });
  }, [turns.length, ask.isWriting, written]);

  const send = (text: string) => {
    const content = text.trim();
    if (!content || ask.isWriting) return;
    const next: Array<Turn> = [...turns, { role: "user", content }];
    setConversation({ ...conversation, turns: next });
    setQuestion("");
    ask.ask(next.map(({ role, content: said }) => ({ role, content: said })));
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
            disabled={ask.isWriting}
            onClick={() => {
              // A conversation of its own, so nothing said of the old one
              // (an answer, a failure) is taken for this one's.
              setConversation(newConversation());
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
        // The answer is what the lead came for, so it is set as open text
        // across the page and the question that led to it is the quiet part.
        <ol className="flex flex-col gap-5" aria-live="polite">
          {turns.map((turn, index) =>
            // Turns are only ever appended, so the position is a stable key.
            turn.role === "user" ? (
              <li
                key={index}
                className="flex justify-end not-first:border-t not-first:pt-6"
              >
                <p className="bg-muted max-w-[85%] rounded-lg px-3.5 py-2 text-sm leading-relaxed break-words whitespace-pre-wrap">
                  <span className="sr-only">You asked: </span>
                  {turn.content}
                </p>
              </li>
            ) : (
              <li key={index} className="max-w-prose space-y-3 pb-1">
                <AiText
                  content={turn.content}
                  references={turn.references ?? []}
                />
                <p className="text-muted-foreground flex flex-wrap items-center gap-1.5 text-xs">
                  <SparklesIcon aria-hidden className="size-3" />
                  {turn.model},{" "}
                  {turn.consulted && turn.consulted.length > 0
                    ? `after looking at ${turn.consulted.join(", ")}.`
                    : "from the overview alone."}
                </p>
              </li>
            )
          )}
          {ask.isWriting ? (
            <li className="max-w-prose pb-1">
              <WritingProgress
                writing={ask.writing}
                starting="Reading what teamwise has collected"
              />
            </li>
          ) : null}
        </ol>
      )}

      {ask.error && !ask.isWriting ? (
        <p role="alert" className="text-destructive text-sm">
          {ask.error}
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
        <Button type="submit" disabled={!question.trim() || ask.isWriting}>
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
