import { RefreshCwIcon, SparklesIcon } from "lucide-react";

import {
  Button,
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Skeleton,
} from "@teamwise/ui";

import { errorMessage } from "@/lib/api/client";
import { useAiStatus, useBriefing, useWriteBriefing } from "@/hooks/api/use-ai";

import { AiNoteText } from "./ai-note";

/**
 * The day's briefing, written by a model on request and kept until asked
 * for again. Absent altogether when no LLM gateway is configured.
 */
export function BriefingCard() {
  const status = useAiStatus();
  const briefing = useBriefing();
  const write = useWriteBriefing();

  if (!status.data?.configured) return null;
  const note = briefing.data;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <SparklesIcon aria-hidden className="size-4" />
          Briefing
        </CardTitle>
        <CardDescription>
          A model&apos;s reading of everything below. Written only when you ask.
        </CardDescription>
        <CardAction>
          <Button
            variant="outline"
            size="sm"
            disabled={write.isPending}
            onClick={() => {
              write.mutate();
            }}
          >
            <RefreshCwIcon data-icon="inline-start" />
            {note ? "Write it again" : "Write today's briefing"}
          </Button>
        </CardAction>
      </CardHeader>
      {write.isPending ? (
        <CardContent className="space-y-2">
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-5/6" />
          <Skeleton className="h-4 w-2/3" />
        </CardContent>
      ) : write.isError ? (
        <CardContent>
          <p role="alert" className="text-destructive text-sm">
            {errorMessage(write.error)}
          </p>
        </CardContent>
      ) : note ? (
        <CardContent>
          <AiNoteText note={note} />
        </CardContent>
      ) : null}
    </Card>
  );
}
