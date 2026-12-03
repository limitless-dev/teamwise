import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { CalendarDaysIcon } from "lucide-react";

import type { TimelineEventKind } from "@teamwise/contracts";
import {
  Button,
  cn,
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  SelectInput,
  Skeleton,
} from "@teamwise/ui";

import { plural } from "@/lib/format";
import { timelineQueryOptions, useTimeline } from "@/hooks/api/use-dashboards";
import { useProjects } from "@/hooks/api/use-projects";
import { FreshnessBar } from "@/components/dashboard/freshness-bar";
import { Page } from "@/components/layout/page";
import { QueryError } from "@/components/layout/query-error";
import {
  KIND_META,
  KINDS,
  splitTimeline,
} from "@/components/timeline/kind-meta";
import { TimelineSection } from "@/components/timeline/timeline-section";

const ALL_PROJECTS = "";

function TimelinePage() {
  const timeline = useTimeline();
  const projects = useProjects();
  const [hidden, setHidden] = useState<Array<TimelineEventKind>>([]);
  const [project, setProject] = useState(ALL_PROJECTS);

  const view = timeline.data;
  const events = view?.events ?? [];
  const projectNames = [
    ...new Set(events.map((event) => event.projectName)),
  ].filter((name) => name !== null);
  const inProject = events.filter(
    (event) => project === ALL_PROJECTS || event.projectName === project
  );
  const shown = inProject.filter((event) => !hidden.includes(event.kind));
  const { ahead, behind } = splitTimeline(shown);
  const filtered = shown.length < events.length;
  const nothingSetUp = projects.data?.length === 0;

  return (
    <Page
      title="Timeline"
      description="What is dated ahead in your Projects and what has happened: Releases, Promotions, sprint dates, Jira version dates and issue due dates. For the last two weeks it also lists each status change in the active sprints and each merged Merge Request."
    >
      {timeline.isError ? (
        <QueryError
          error={timeline.error}
          onRetry={() => void timeline.refetch()}
        />
      ) : null}

      {view ? <FreshnessBar freshness={view.freshness} /> : null}

      {timeline.isPending ? (
        <div className="flex flex-col gap-4">
          <Skeleton className="h-8 w-full max-w-xl" />
          <Skeleton className="h-40 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      ) : !view ? null : nothingSetUp ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <CalendarDaysIcon />
            </EmptyMedia>
            <EmptyTitle>Nothing to put on a timeline yet</EmptyTitle>
            <EmptyDescription>
              Add a Project with its Jira Sources and Repositories. Their
              Releases, promotions, sprints and due dates appear here.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button render={<Link to="/settings/projects" />}>
              Open Projects
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <>
          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div
                role="group"
                aria-label="Show these kinds of event"
                className="flex flex-wrap gap-1.5"
              >
                {KINDS.map((kind) => {
                  const meta = KIND_META[kind];
                  const on = !hidden.includes(kind);
                  return (
                    <Button
                      key={kind}
                      variant={on ? "secondary" : "outline"}
                      size="sm"
                      aria-pressed={on}
                      className={cn(
                        !on &&
                          "text-muted-foreground border-dashed opacity-80 shadow-none"
                      )}
                      onClick={() => {
                        setHidden((current) =>
                          on
                            ? [...current, kind]
                            : current.filter((other) => other !== kind)
                        );
                      }}
                    >
                      <meta.icon data-icon="inline-start" />
                      {meta.filterLabel}
                      <span className="text-muted-foreground tabular-nums">
                        {
                          inProject.filter((event) => event.kind === kind)
                            .length
                        }
                      </span>
                    </Button>
                  );
                })}
              </div>
              {projectNames.length > 1 ? (
                <SelectInput
                  size="sm"
                  aria-label="Show one Project"
                  value={project}
                  onValueChange={setProject}
                  options={[
                    { value: ALL_PROJECTS, label: "All Projects" },
                    ...projectNames.map((name) => ({
                      value: name,
                      label: name,
                    })),
                  ]}
                />
              ) : null}
            </div>
            <p
              aria-live="polite"
              className="text-muted-foreground text-sm tabular-nums"
            >
              {filtered
                ? `Showing ${shown.length} of ${plural(events.length, "event")}.`
                : `Showing all ${plural(events.length, "event")}.`}
            </p>
          </div>

          <TimelineSection
            title="Ahead"
            groups={ahead}
            empty={
              filtered
                ? "Nothing dated today or later matches the filters."
                : "Nothing is dated today or later: no sprint dates, Jira version dates or issue due dates."
            }
          />
          <TimelineSection
            title="Behind"
            groups={behind}
            empty={
              filtered
                ? "Nothing before today matches the filters."
                : "Nothing is dated before today: no Releases, promotions or passed dates."
            }
          />
        </>
      )}
    </Page>
  );
}

export const Route = createFileRoute("/timeline")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(timelineQueryOptions()),
  component: TimelinePage,
});
