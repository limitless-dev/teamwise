import { useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { createFileRoute } from "@tanstack/react-router";
import { InfoIcon } from "lucide-react";
import { useForm, useWatch, type Control } from "react-hook-form";
import { toast } from "sonner";

import {
  DEFAULT_SETTINGS,
  POLLING_KINDS,
  settingsSchema,
  type PollingKind,
  type Settings,
} from "@teamwise/contracts";
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
  Label,
  NumberInput,
  Skeleton,
} from "@teamwise/ui";

import { errorMessage } from "@/lib/api/client";
import { applyServerError } from "@/lib/form";
import { formatSeconds } from "@/lib/format";
import {
  settingsQueryOptions,
  useSaveSettings,
  useSettings,
} from "@/hooks/api/use-settings";
import { FormError } from "@/components/form-field";
import { Page } from "@/components/layout/page";
import { QueryError } from "@/components/layout/query-error";

/** The interval in friendlier units, updating as the number is typed. */
function Readable({
  control,
  kind,
}: {
  control: Control<Settings>;
  kind: PollingKind;
}) {
  const value = useWatch({ control, name: `polling.${kind}` });
  const text = formatSeconds(Number(value));
  return text && Number(value) >= 60 ? (
    <span className="text-muted-foreground text-xs tabular-nums">{text}</span>
  ) : null;
}

function SettingsForm({ settings }: { settings: Settings }) {
  const save = useSaveSettings();
  const form = useForm<Settings>({
    resolver: zodResolver(settingsSchema),
    defaultValues: settings,
  });
  const { errors, isDirty } = form.formState;

  useEffect(() => {
    form.reset(settings);
  }, [settings, form]);

  const submit = form.handleSubmit((data) => {
    save.mutate(data, {
      onSuccess: () => toast.success("Settings saved."),
      onError: (error) => {
        applyServerError(error, form.setError, [
          "polling",
          "thresholds",
          "defaultCoverageBranch",
        ]);
      },
    });
  });

  // This page resets what it shows. The model chosen under Settings > AI
  // and the Placeholders under Settings > Members are not on it, so they
  // are kept.
  const defaults: Settings = {
    ...DEFAULT_SETTINGS,
    aiModel: settings.aiModel,
    placeholders: settings.placeholders,
  };
  const isDefault = JSON.stringify(settings) === JSON.stringify(defaults);
  const number = { valueAsNumber: true } as const;

  return (
    <form
      noValidate
      onSubmit={(event) => void submit(event)}
      className="flex flex-col gap-6"
    >
      <Card>
        <CardHeader>
          <CardTitle>How often to refresh</CardTitle>
          <CardDescription>
            In seconds. Teamwise cannot be notified by Jira or GitLab, so it
            asks them on a schedule. Shorter intervals mean fresher data and
            more requests to the company servers.
          </CardDescription>
        </CardHeader>
        <CardContent className="divide-y">
          {POLLING_KINDS.map(({ kind, label, description }) => {
            const id = `polling-${kind}`;
            const error = errors.polling?.[kind]?.message;
            return (
              <div
                key={kind}
                className="grid gap-x-6 gap-y-2 py-3 first:pt-0 last:pb-0 sm:grid-cols-[1fr_auto] sm:items-center"
              >
                <div className="space-y-0.5">
                  <Label htmlFor={id}>{label}</Label>
                  <p
                    id={`${id}-help`}
                    className="text-muted-foreground text-sm"
                  >
                    {description}
                  </p>
                  {error ? (
                    <p role="alert" className="text-destructive text-sm">
                      {error}
                    </p>
                  ) : null}
                </div>
                <div className="flex items-center gap-2 sm:justify-end">
                  <Readable control={form.control} kind={kind} />
                  <NumberInput
                    id={id}
                    min={30}
                    step={1}
                    aria-describedby={`${id}-help`}
                    aria-invalid={Boolean(error)}
                    {...form.register(`polling.${kind}`, number)}
                  />
                  <span className="text-muted-foreground text-sm">s</span>
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Thresholds</CardTitle>
          <CardDescription>
            When something counts as needing your attention.
          </CardDescription>
        </CardHeader>
        <CardContent className="divide-y">
          {(
            [
              {
                name: "staleMergeRequestDays",
                label: "Stale Merge Request",
                description:
                  "An open Merge Request with no activity for this many days.",
                unit: "days",
              },
              {
                name: "stalledIssueDays",
                label: "Stalled sprint issue",
                description:
                  "A sprint issue whose status has not changed for this many days.",
                unit: "days",
              },
              {
                name: "codeWindowDays",
                label: "History read for the Insights",
                description:
                  "How far back the changes to the code are read. Takes effect at the next refresh.",
                unit: "days",
              },
              {
                name: "hotspotChanges",
                label: "Hotspot",
                description:
                  "A file changed at least this many times in that history.",
                unit: "changes",
              },
              {
                name: "markerCount",
                label: "File full of notes",
                description:
                  "A file holding at least this many TODO and FIXME notes.",
                unit: "notes",
              },
              {
                name: "ownerSharePercent",
                label: "Single owner of an Area",
                description:
                  "One person holds at least this much of what those still here know of it...",
                unit: "%",
              },
              {
                name: "secondSharePercent",
                label: "A meaningful share",
                description:
                  "...and nobody else holds this much. Less than this of an Area is not Knowledge of it.",
                unit: "%",
              },
              {
                name: "usualSprints",
                label: "A person's Usual",
                description:
                  "How many issues someone held per sprint, averaged over this many of the last closed sprints...",
                unit: "sprints",
              },
              {
                name: "aboveUsualPercent",
                label: "Above their Usual",
                description:
                  "...and what they hold now is marked on the Workload page from this share of it, when that is at least two issues more.",
                unit: "%",
              },
            ] as const
          ).map(({ name, label, description, unit }) => {
            const id = `threshold-${name}`;
            const error = errors.thresholds?.[name]?.message;
            return (
              <div
                key={name}
                className="grid gap-x-6 gap-y-2 py-3 first:pt-0 last:pb-0 sm:grid-cols-[1fr_auto] sm:items-center"
              >
                <div className="space-y-0.5">
                  <Label htmlFor={id}>{label}</Label>
                  <p className="text-muted-foreground text-sm">{description}</p>
                  {error ? (
                    <p role="alert" className="text-destructive text-sm">
                      {error}
                    </p>
                  ) : null}
                </div>
                <div className="flex items-center gap-2 sm:justify-end">
                  <NumberInput
                    id={id}
                    min={1}
                    step={1}
                    aria-invalid={Boolean(error)}
                    {...form.register(`thresholds.${name}`, number)}
                  />
                  <span className="text-muted-foreground text-sm">{unit}</span>
                </div>
              </div>
            );
          })}
          <div className="grid gap-x-6 gap-y-2 py-3 last:pb-0 sm:grid-cols-[1fr_auto] sm:items-center">
            <div className="space-y-0.5">
              <Label htmlFor="default-coverage-branch">
                Default coverage branch
              </Label>
              <p className="text-muted-foreground text-sm">
                Given to a newly added Repository. Each Repository can use its
                own.
              </p>
              {errors.defaultCoverageBranch ? (
                <p role="alert" className="text-destructive text-sm">
                  {errors.defaultCoverageBranch.message}
                </p>
              ) : null}
            </div>
            <Input
              id="default-coverage-branch"
              className="w-40 font-mono text-sm"
              spellCheck={false}
              autoComplete="off"
              aria-invalid={Boolean(errors.defaultCoverageBranch)}
              {...form.register("defaultCoverageBranch")}
            />
          </div>
        </CardContent>
      </Card>

      <FormError message={errors.root?.message} />

      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" disabled={!isDirty || save.isPending}>
          Save changes
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={!isDirty}
          onClick={() => {
            form.reset(settings);
          }}
        >
          Discard
        </Button>
        <Button
          type="button"
          variant="ghost"
          className="ms-auto"
          disabled={isDefault || save.isPending}
          onClick={() => {
            save.mutate(defaults, {
              onSuccess: () => toast.success("Back to the defaults."),
              onError: (error) => toast.error(errorMessage(error)),
            });
          }}
        >
          Reset to defaults
        </Button>
      </div>
    </form>
  );
}

function RefreshPage() {
  const settings = useSettings();
  return (
    <Page
      title="Refresh and thresholds"
      description="Defaults that suit most teams, each of which you can override."
    >
      <Alert variant="info">
        <InfoIcon />
        <AlertTitle>Stored now, used from the next step</AlertTitle>
        <AlertDescription>
          Background refreshing arrives with the attention screen. Until then
          these values are saved but nothing polls on a schedule.
        </AlertDescription>
      </Alert>
      {settings.isPending ? (
        <Skeleton className="h-96 w-full" />
      ) : settings.isError ? (
        <QueryError
          error={settings.error}
          onRetry={() => void settings.refetch()}
        />
      ) : (
        <SettingsForm settings={settings.data} />
      )}
    </Page>
  );
}

export const Route = createFileRoute("/settings/refresh")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(settingsQueryOptions()),
  component: RefreshPage,
});
