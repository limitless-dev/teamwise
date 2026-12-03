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
import {
  useAiStatus,
  useSprintRisks,
  useWriteSprintRisks,
} from "@/hooks/api/use-ai";

import { AiNoteText } from "./ai-note";

/**
 * A model's notes on what puts one Project's sprint at risk. Written on
 * request and kept. Absent altogether when no LLM gateway is configured.
 */
export function SprintRisksCard({ projectId }: { projectId: string }) {
  const status = useAiStatus();
  const risks = useSprintRisks(projectId);
  const write = useWriteSprintRisks(projectId);

  if (!status.data?.configured) return null;
  const note = risks.data;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <SparklesIcon aria-hidden className="size-4" />
          Risk notes
        </CardTitle>
        <CardDescription>
          A model&apos;s reading of the sprint below: what is at risk and what
          to do next. Written only when you ask.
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
            {note ? "Write them again" : "Write risk notes"}
          </Button>
        </CardAction>
      </CardHeader>
      {write.isPending ? (
        <CardContent className="space-y-2">
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-4/5" />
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
