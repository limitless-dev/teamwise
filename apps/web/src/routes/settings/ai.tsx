import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { TriangleAlertIcon } from "lucide-react";
import { toast } from "sonner";

import {
  Alert,
  AlertDescription,
  AlertTitle,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  SelectInput,
  Skeleton,
} from "@teamwise/ui";

import { errorMessage } from "@/lib/api/client";
import { hostOf } from "@/lib/format";
import { aiStatusQueryOptions, useAiStatus } from "@/hooks/api/use-ai";
import { useAppInfo } from "@/hooks/api/use-app-info";
import { useSaveSettings, useSettings } from "@/hooks/api/use-settings";
import { FormField } from "@/components/form-field";
import { Page } from "@/components/layout/page";
import { QueryError } from "@/components/layout/query-error";

const GATEWAY_DEFAULT = "";

const FEATURES = [
  [
    "Briefing",
    "At the top of Needs my attention: the day in a few lines, written when you ask.",
  ],
  [
    "Merge Request summaries",
    "On a Merge Request's menu: what it changes and what deserves a careful look.",
  ],
  [
    "Sprint risk notes",
    "On Sprints and workload: what puts the sprint at risk and what to do next.",
  ],
  [
    "Ask",
    "Questions in plain language, answered from what teamwise has collected.",
  ],
  [
    "Comment drafts",
    "In a comment dialog: a draft from a line of intent, for you to edit and post.",
  ],
] as const;

function AiSettingsPage() {
  const status = useAiStatus();
  const settings = useSettings();
  const appInfo = useAppInfo();
  const save = useSaveSettings();
  const queryClient = useQueryClient();

  const ai = status.data;
  const chosen = settings.data?.aiModel ?? GATEWAY_DEFAULT;
  const envDefault = appInfo.data?.llm.defaultModel ?? null;
  // A model chosen earlier that the gateway no longer lists stays selectable,
  // so the mismatch is visible rather than silently replaced.
  const models = [
    ...new Set([...(ai?.models ?? []), ...(chosen ? [chosen] : [])]),
  ];

  const choose = (model: string) => {
    if (!settings.data) return;
    save.mutate(
      { ...settings.data, aiModel: model === GATEWAY_DEFAULT ? null : model },
      {
        onSuccess: () => {
          toast.success(
            model === GATEWAY_DEFAULT
              ? "Using the default model"
              : `Using ${model}`
          );
          void queryClient.invalidateQueries({
            queryKey: aiStatusQueryOptions().queryKey,
          });
        },
        onError: (error) => {
          toast.error(errorMessage(error));
        },
      }
    );
  };

  return (
    <Page
      title="AI"
      description="The AI features go through the company's LLM gateway. A model only reads and writes text for you: teamwise never lets it send anything to Jira or GitLab."
    >
      {status.isError ? (
        <QueryError
          error={status.error}
          onRetry={() => void status.refetch()}
        />
      ) : !ai ? (
        <Skeleton className="h-40 w-full" />
      ) : !ai.configured ? (
        <Alert variant="warning">
          <TriangleAlertIcon />
          <AlertTitle>AI is switched off</AlertTitle>
          <AlertDescription>
            Set LLM_BASE_URL (the gateway&apos;s OpenAI-compatible address,
            ending in /v1) and LLM_API_KEY in .env, then restart the backend.
            Everything else in teamwise works without it.
          </AlertDescription>
        </Alert>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Model</CardTitle>
            <CardDescription>
              Gateway:{" "}
              {appInfo.data?.mode === "simulated"
                ? "built-in simulator"
                : (hostOf(appInfo.data?.llm.baseUrl ?? null) ?? "unknown")}
              . The list is read from the gateway each time, so a newly offered
              model appears here without a change to teamwise.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {ai.problem ? (
              <Alert variant="warning">
                <TriangleAlertIcon />
                <AlertTitle>
                  The gateway&apos;s models could not be listed
                </AlertTitle>
                <AlertDescription>{ai.problem}</AlertDescription>
              </Alert>
            ) : null}
            <div className="max-w-sm">
              <FormField
                id="ai-model"
                label="Model for every AI feature"
                description={
                  ai.model
                    ? `In use now: ${ai.model}. The models must handle text; none is ever sent an image.`
                    : "No model is available yet."
                }
              >
                <SelectInput
                  id="ai-model"
                  className="w-full"
                  value={chosen}
                  disabled={!settings.data || save.isPending}
                  onValueChange={choose}
                  options={[
                    {
                      value: GATEWAY_DEFAULT,
                      label: envDefault
                        ? `Default from .env (${envDefault})`
                        : "First model the gateway lists",
                    },
                    ...models.map((model) => ({
                      value: model,
                      label: ai.models.includes(model)
                        ? model
                        : `${model} (no longer offered by the gateway)`,
                    })),
                  ]}
                />
              </FormField>
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Where AI appears</CardTitle>
          <CardDescription>
            Each runs only when you ask, and says which model wrote it.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <dl className="divide-y text-sm">
            {FEATURES.map(([name, where]) => (
              <div
                key={name}
                className="grid gap-x-4 gap-y-0.5 py-2.5 first:pt-0 last:pb-0 sm:grid-cols-[12rem_1fr]"
              >
                <dt className="font-medium">{name}</dt>
                <dd className="text-muted-foreground">{where}</dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>
    </Page>
  );
}

export const Route = createFileRoute("/settings/ai")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(aiStatusQueryOptions()),
  component: AiSettingsPage,
});
