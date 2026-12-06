import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { CalendarDaysIcon } from "lucide-react";

import type { TimelineEvent } from "@teamwise/contracts";
import {
  Button,
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  SearchBox,
  Skeleton,
} from "@teamwise/ui";

import { timelineQueryOptions, useTimeline } from "@/hooks/api/use-dashboards";
import { useProjects } from "@/hooks/api/use-projects";
import { useRepositoryLookup } from "@/hooks/api/use-repositories";
import { useFilters, type Facet } from "@/hooks/use-table";
import {
  FilterResults,
  TableFiltration,
} from "@/components/dashboard/table-filters";
import { Page } from "@/components/layout/page";
import { QueryError } from "@/components/layout/query-error";
import { repositoryFacets } from "@/components/repositories/repository-filters";
import {
  KIND_META,
  KINDS,
  splitTimeline,
} from "@/components/timeline/kind-meta";
import { TimelineRail } from "@/components/timeline/timeline-rail";

/** What the timeline can be filtered by, in the order the panel lists. */
const FACETS = {
  kind: {
    label: "Kind of event",
    of: (event) => KIND_META[event.kind].filterLabel,
    order: KINDS.map((kind) => KIND_META[kind].filterLabel),
  },
  project: { label: "Project", of: (event) => event.projectName },
  person: {
    label: "Person",
    of: (event) => event.person,
    none: "No one named",
  },
} satisfies Record<string, Facet<TimelineEvent>>;

const NONE: Array<TimelineEvent> = [];

/** Whether an event has every word of the search somewhere in what it shows. */
function matches(event: TimelineEvent, words: Array<string>): boolean {
  const text = [
    event.title,
    event.detail,
    event.person,
    event.projectName,
    KIND_META[event.kind].label,
  ]
    .join(" ")
    .toLowerCase();
  return words.every((word) => text.includes(word));
}

function TimelinePage() {
  const timeline = useTimeline();
  const projects = useProjects();
  const [query, setQuery] = useState("");

  const view = timeline.data;
  const events = view?.events ?? NONE;
  const lookup = useRepositoryLookup();
  const facets = useMemo(() => {
    const { repository, category } = repositoryFacets<TimelineEvent>(
      lookup,
      (event) => event.repositoryId
    );
    const { kind, project, person } = FACETS;
    return { kind, project, repository, category, person };
  }, [lookup]);
  const { filtered: kept, ...filters } = useFilters(events, facets, lookup);
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const shown =
    words.length > 0 ? kept.filter((event) => matches(event, words)) : kept;
  const { ahead, behind } = splitTimeline(shown);
  const severalProjects =
    new Set(events.map((event) => event.projectName)).size > 1;
  const nothingSetUp = projects.data?.length === 0;

  return (
    <Page
      title="Timeline"
      description="What is dated ahead in your Projects and what happened in them. Status changes and merged Merge Requests go back two weeks."
      freshness={view?.freshness}
    >
      {timeline.isError ? (
        <QueryError
          error={timeline.error}
          onRetry={() => void timeline.refetch()}
        />
      ) : null}

      {timeline.isPending ? (
        <div className="flex flex-col gap-4">
          <Skeleton className="h-8 w-full max-w-xs" />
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
              Releases, Deployments, sprints and due dates appear here.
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
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <SearchBox
                size="sm"
                aria-label="Search the timeline"
                placeholder="Search issues, Repositories, people"
                className="w-72 max-w-full"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                }}
                onClear={() => {
                  setQuery("");
                }}
              />
              <TableFiltration filters={filters} size="sm" align="start" />
            </div>
            <FilterResults
              filters={filters}
              shown={shown.length}
              total={events.length}
              noun="events"
            />
          </div>

          <TimelineRail
            ahead={ahead}
            behind={behind}
            filtered={shown.length < events.length}
            showProject={severalProjects}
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
