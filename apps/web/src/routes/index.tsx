import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { PartyPopperIcon, SettingsIcon } from "lucide-react";

import type { AttentionItem, AttentionScope } from "@teamwise/contracts";
import {
  Button,
  Card,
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
import { BriefingCard } from "@/components/ai/briefing-card";
import { AttentionRow } from "@/components/attention/attention-row";
import { FreshnessBar } from "@/components/dashboard/freshness-bar";
import { Page } from "@/components/layout/page";
import { QueryError } from "@/components/layout/query-error";

type Tab = AttentionScope | "dismissed";

const EMPTY: Record<Tab, { title: string; description: string }> = {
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

function AttentionPage() {
  const attention = useAttention();
  const projects = useProjects();
  const [tab, setTab] = useState<Tab>("personal");
  const [project, setProject] = useState(ALL_PROJECTS);

  const view = attention.data;
  const inProject = (item: AttentionItem) =>
    project === ALL_PROJECTS || item.projectName === project;
  const items = (view?.items ?? []).filter(inProject);
  const shown = items.filter((item) =>
    tab === "dismissed" ? item.dismissed : !item.dismissed && item.scope === tab
  );
  const count = (wanted: Tab) =>
    items.filter((item) =>
      wanted === "dismissed"
        ? item.dismissed
        : !item.dismissed && item.scope === wanted
    ).length;
  const projectNames = [
    ...new Set((view?.items ?? []).map((item) => item.projectName)),
  ].filter((name) => name !== null);
  const nothingSetUp = projects.data?.length === 0;

  return (
    <Page
      title="Needs my attention"
      description="What is waiting on you, and what in your Projects needs a push. Putting an item aside hides it here only; nothing changes in Jira or GitLab."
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

      {view ? <FreshnessBar freshness={view.freshness} /> : null}

      <BriefingCard />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          value={tab}
          onValueChange={(value) => {
            setTab(value as Tab);
          }}
        >
          <TabsList>
            <TabsTrigger value="personal">
              For me
              <span className="text-muted-foreground tabular-nums">
                {count("personal")}
              </span>
            </TabsTrigger>
            <TabsTrigger value="team">
              In my Teams
              <span className="text-muted-foreground tabular-nums">
                {count("team")}
              </span>
            </TabsTrigger>
            <TabsTrigger value="dismissed">
              Put aside
              <span className="text-muted-foreground tabular-nums">
                {count("dismissed")}
              </span>
            </TabsTrigger>
          </TabsList>
        </Tabs>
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
      </div>

      {attention.isPending ? (
        <Skeleton className="h-64 w-full" />
      ) : shown.length === 0 ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <PartyPopperIcon />
            </EmptyMedia>
            <EmptyTitle>{EMPTY[tab].title}</EmptyTitle>
            <EmptyDescription>{EMPTY[tab].description}</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        <Card className="py-0">
          <ul className="divide-y">
            {shown.map((item) => (
              <AttentionRow key={item.key} item={item} />
            ))}
          </ul>
        </Card>
      )}
    </Page>
  );
}

export const Route = createFileRoute("/")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(attentionQueryOptions()),
  component: AttentionPage,
});
