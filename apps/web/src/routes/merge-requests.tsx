import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { SettingsIcon } from "lucide-react";

import type { MergeRequest } from "@teamwise/contracts";
import {
  Button,
  Card,
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  SearchBox,
  SelectInput,
  Skeleton,
  Switch,
  Tabs,
  TabsList,
  TabsTrigger,
} from "@teamwise/ui";

import { plural } from "@/lib/format";
import {
  mergeRequestsQueryOptions,
  useMergeRequests,
} from "@/hooks/api/use-dashboards";
import { useProjects } from "@/hooks/api/use-projects";
import { FreshnessBar } from "@/components/dashboard/freshness-bar";
import { Page } from "@/components/layout/page";
import { QueryError } from "@/components/layout/query-error";
import { MergeRequestTable } from "@/components/merge-requests/merge-request-table";

type Tab = "open" | "merged";

const ALL_PROJECTS = "";

function MergeRequestsPage() {
  const mergeRequests = useMergeRequests();
  const projects = useProjects();
  const [tab, setTab] = useState<Tab>("open");
  const [project, setProject] = useState(ALL_PROJECTS);
  const [staleOnly, setStaleOnly] = useState(false);
  const [query, setQuery] = useState("");

  const view = mergeRequests.data;
  const projectNames = [
    ...new Set(
      [...(view?.open ?? []), ...(view?.merged ?? [])].map(
        (mergeRequest) => mergeRequest.projectName
      )
    ),
  ].sort((a, b) => a.localeCompare(b));
  // A Project whose Merge Requests have all gone is no longer a filter.
  const chosen = projectNames.includes(project) ? project : ALL_PROJECTS;
  const inProject = (mergeRequest: MergeRequest) =>
    chosen === ALL_PROJECTS || mergeRequest.projectName === chosen;

  const open = (view?.open ?? []).filter(inProject);
  const merged = (view?.merged ?? []).filter(inProject);
  const stale = open.filter((mergeRequest) => mergeRequest.stale);
  const inTab = tab === "merged" ? merged : staleOnly ? stale : open;
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const shown =
    words.length === 0
      ? inTab
      : inTab.filter((mergeRequest) => {
          const text = [
            mergeRequest.title,
            mergeRequest.reference,
            mergeRequest.sourceBranch,
            mergeRequest.targetBranch,
            mergeRequest.author?.name ?? "",
            ...mergeRequest.issueKeys,
          ]
            .join(" ")
            .toLowerCase();
          return words.every((word) => text.includes(word));
        });
  const staleAfter = view ? plural(view.staleAfterDays, "day") : "";
  const nothingSetUp = projects.data?.length === 0;

  return (
    <Page
      className="max-w-6xl"
      title="Merge Requests"
      description="Open and recently merged Merge Requests in the Repositories of your Projects."
    >
      {mergeRequests.isError ? (
        <QueryError
          error={mergeRequests.error}
          onRetry={() => void mergeRequests.refetch()}
        />
      ) : null}

      {view ? <FreshnessBar freshness={view.freshness} /> : null}

      {mergeRequests.isPending ? (
        <div className="flex flex-col gap-4">
          <Skeleton className="h-9 w-64" />
          <Skeleton className="h-72 w-full" />
        </div>
      ) : !view ? null : nothingSetUp ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <SettingsIcon />
            </EmptyMedia>
            <EmptyTitle>No Projects yet</EmptyTitle>
            <EmptyDescription>
              Add a Project with its Repositories to see their Merge Requests
              here.
            </EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Button render={<Link to="/settings/projects" />}>
              Set up a Project
            </Button>
          </EmptyContent>
        </Empty>
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
            <Tabs
              value={tab}
              onValueChange={(value) => {
                setTab(value as Tab);
              }}
            >
              <TabsList>
                <TabsTrigger value="open">
                  Open
                  <span className="text-muted-foreground tabular-nums">
                    {open.length}
                  </span>
                </TabsTrigger>
                <TabsTrigger value="merged">
                  Recently merged
                  <span className="text-muted-foreground tabular-nums">
                    {merged.length}
                  </span>
                </TabsTrigger>
              </TabsList>
            </Tabs>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <SearchBox
                size="sm"
                aria-label="Search Merge Requests"
                placeholder="Search"
                className="w-56"
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                }}
                onClear={() => {
                  setQuery("");
                }}
              />
              {tab === "open" ? (
                <label className="flex items-center gap-2 text-sm">
                  <Switch
                    size="sm"
                    checked={staleOnly}
                    onCheckedChange={setStaleOnly}
                  />
                  <span>
                    Stale only{" "}
                    <span className="text-muted-foreground">
                      (no activity for over {staleAfter})
                    </span>
                  </span>
                </label>
              ) : null}
              {projectNames.length > 1 ? (
                <SelectInput
                  size="sm"
                  aria-label="Show one Project"
                  value={chosen}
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
          </div>

          {shown.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              {words.length > 0 && inTab.length > 0
                ? `No Merge Request here matches "${query.trim()}".`
                : tab === "merged"
                  ? "No Merge Request was merged in the last few weeks."
                  : staleOnly && open.length > 0
                    ? `None of the ${plural(open.length, "open Merge Request")} has gone without activity for over ${staleAfter}.`
                    : "No Merge Requests are open."}
            </p>
          ) : (
            <Card className="py-0">
              <MergeRequestTable
                mergeRequests={shown}
                issues={view.issues}
                staleAfterDays={view.staleAfterDays}
                state={tab === "merged" ? "merged" : "opened"}
              />
            </Card>
          )}
        </>
      )}
    </Page>
  );
}

export const Route = createFileRoute("/merge-requests")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(mergeRequestsQueryOptions()),
  component: MergeRequestsPage,
});
