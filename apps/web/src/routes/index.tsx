import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { PartyPopperIcon, SettingsIcon } from "lucide-react";

import type { AttentionItem, AttentionPriority } from "@teamwise/contracts";
import {
  Button,
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  SelectInput,
  Skeleton,
  Tabs,
  TabsList,
  TabsTrigger,
} from "@teamwise/ui";

import {
  attentionQueryOptions,
  useAttention,
} from "@/hooks/api/use-dashboards";
import { useProjects } from "@/hooks/api/use-projects";
import { useRepositoryLookup } from "@/hooks/api/use-repositories";
import { useFilters } from "@/hooks/use-table";
import { BriefingBar } from "@/components/ai/briefing-bar";
import {
  AttentionLane,
  AttentionList,
} from "@/components/attention/attention-lane";
import { toRows } from "@/components/attention/attention-rows";
import { PRIORITIES } from "@/components/attention/kind-meta";
import {
  FilterResults,
  TableFiltration,
} from "@/components/dashboard/table-filters";
import { Page } from "@/components/layout/page";
import { QueryError } from "@/components/layout/query-error";
import { repositoryFacets } from "@/components/repositories/repository-filters";

type Tab = "all" | "personal" | "team" | "dismissed";

const TABS: Array<{ value: Tab; label: string }> = [
  { value: "all", label: "Everything" },
  { value: "personal", label: "For me" },
  { value: "team", label: "In my Teams" },
  { value: "dismissed", label: "Put aside" },
];

const EMPTY: Record<Tab, { title: string; description: string }> = {
  all: {
    title: "Nothing needs you right now",
    description:
      "Nobody is waiting on you, and nothing in your Projects is broken, blocked or slowing down.",
  },
  personal: {
    title: "Nothing is waiting on you",
    description:
      "No review requests, mentions, to-dos or open issues assigned to you.",
  },
  team: {
    title: "Nothing in your Teams needs a push",
    description:
      "No failed pipelines, stale Merge Requests, or blocked, stalled or unassigned issues.",
  },
  dismissed: {
    title: "Nothing put aside",
    description:
      "Items you put aside are kept here, so you can bring them back.",
  },
};

const ALL_PROJECTS = "";

const inTab = (tab: Tab) => (item: AttentionItem) =>
  tab === "dismissed"
    ? item.dismissed
    : !item.dismissed && (tab === "all" || item.scope === tab);

function AttentionPage() {
  const attention = useAttention();
  const projects = useProjects();
  const [tab, setTab] = useState<Tab>("all");
  const [project, setProject] = useState(ALL_PROJECTS);
  // Lanes the lead opened or folded by hand; the rest follow `startsOpen`.
  const [opened, setOpened] = useState<
    Partial<Record<AttentionPriority, boolean>>
  >({});

  const view = attention.data;
  const projectNames = [
    ...new Set((view?.items ?? []).map((item) => item.projectName)),
  ].filter((name) => name !== null);
  const inProject = useMemo(
    () =>
      (view?.items ?? []).filter(
        (item) => project === ALL_PROJECTS || item.projectName === project
      ),
    [view?.items, project]
  );
  const lookup = useRepositoryLookup();
  const facets = useMemo(
    () => repositoryFacets<AttentionItem>(lookup, (item) => item.repositoryId),
    [lookup]
  );
  const { filtered: items, ...filters } = useFilters(inProject, facets, lookup);
  const rowsOf = (wanted: Tab) => toRows(items.filter(inTab(wanted)));
  const rows = rowsOf(tab);
  // The Project is named on a row only when the list spans several.
  const showProject = new Set(rows.map((row) => row.projectName)).size > 1;
  // What can wait starts folded away, unless it is all there is.
  const startsOpen = (priority: AttentionPriority) =>
    priority !== "later" || rows.every((row) => row.priority === "later");
  const nothingSetUp = projects.data?.length === 0;

  return (
    <Page
      title="Needs my attention"
      description="What is waiting on you and what in your Projects needs a push, most pressing first. Putting an item aside hides it here only; nothing changes in Jira or GitLab."
      className="max-w-6xl"
      freshness={view?.freshness}
    >
      {attention.isError ? (
        <QueryError
          error={attention.error}
          onRetry={() => void attention.refetch()}
        />
      ) : nothingSetUp ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <SettingsIcon />
            </EmptyMedia>
            <EmptyTitle>Tell teamwise what you lead</EmptyTitle>
            <EmptyDescription>
              Add a Project with its Jira Sources and Repositories. Review
              requests, mentions and issues assigned to you appear without that;
              everything about your Teams needs it.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button render={<Link to="/setup" />}>Open setup</Button>
          </EmptyContent>
        </Empty>
      ) : null}

      <BriefingBar />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          className="max-w-full overflow-x-auto"
          value={tab}
          onValueChange={(value) => {
            setTab(value as Tab);
          }}
        >
          <TabsList>
            {TABS.map(({ value, label }) => (
              <TabsTrigger key={value} value={value}>
                {label}
                <span className="text-muted-foreground tabular-nums">
                  {rowsOf(value).length}
                </span>
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {projectNames.length > 1 ? (
            <SelectInput
              size="sm"
              aria-label="Show one Project"
              value={project}
              onValueChange={setProject}
              options={[
                { value: ALL_PROJECTS, label: "All Projects" },
                ...projectNames.map((name) => ({ value: name, label: name })),
              ]}
            />
          ) : null}
          <TableFiltration filters={filters} size="sm" />
        </div>
      </div>

      <FilterResults
        filters={filters}
        shown={items.length}
        total={inProject.length}
        noun="items"
      />

      {attention.isPending ? (
        <Skeleton className="h-64 w-full" />
      ) : rows.length === 0 ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <PartyPopperIcon />
            </EmptyMedia>
            <EmptyTitle>{EMPTY[tab].title}</EmptyTitle>
            <EmptyDescription>{EMPTY[tab].description}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : tab === "dismissed" ? (
        <AttentionList rows={rows} showProject={showProject} />
      ) : (
        <div className="flex flex-col gap-8">
          {PRIORITIES.map((priority) => {
            const lane = rows.filter((row) => row.priority === priority);
            // An empty first lane is good news worth a line; the others say nothing.
            if (lane.length === 0 && priority !== "first") return null;
            return (
              <AttentionLane
                key={priority}
                priority={priority}
                rows={lane}
                showProject={showProject}
                open={opened[priority] ?? startsOpen(priority)}
                onOpenChange={(open) => {
                  setOpened((before) => ({ ...before, [priority]: open }));
                }}
              />
            );
          })}
        </div>
      )}
    </Page>
  );
}

export const Route = createFileRoute("/")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(attentionQueryOptions()),
  component: AttentionPage,
});
