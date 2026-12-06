import { useMemo, useState } from "react";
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
  Skeleton,
  Tabs,
  TabsList,
  TabsTrigger,
} from "@teamwise/ui";

import { plural } from "@/lib/format";
import { useIdentity } from "@/hooks/api/use-app-info";
import {
  mergeRequestsQueryOptions,
  useMergeRequests,
} from "@/hooks/api/use-dashboards";
import { useKnowledge } from "@/hooks/api/use-insights";
import { useProjects } from "@/hooks/api/use-projects";
import { useRepositoryLookup } from "@/hooks/api/use-repositories";
import { useFilters, type Facet } from "@/hooks/use-table";
import {
  FilterResults,
  TableFiltration,
} from "@/components/dashboard/table-filters";
import { ReviewSuggestions } from "@/components/insights/review-suggestions";
import { Page } from "@/components/layout/page";
import { QueryError } from "@/components/layout/query-error";
import { ENVIRONMENT_MERGE } from "@/components/merge-requests/environment-merge";
import { MergeRequestTable } from "@/components/merge-requests/merge-request-table";
import {
  byStatus,
  STATUS_LABELS,
  STATUS_META,
  statusOf,
} from "@/components/merge-requests/status";
import { StatusSummary } from "@/components/merge-requests/status-summary";
import { ExcludedNote } from "@/components/repositories/excluded-note";
import { repositoryFacets } from "@/components/repositories/repository-filters";

type Tab = "open" | "merged";

/** What the Merge Requests can be filtered by, in the order the panel lists. */
const FACETS = {
  status: {
    label: "Status",
    // A merged Merge Request waits on nothing.
    of: (mergeRequest) =>
      mergeRequest.state === "opened"
        ? STATUS_META[statusOf(mergeRequest).status].label
        : null,
    order: STATUS_LABELS,
  },
  project: { label: "Project", of: (mergeRequest) => mergeRequest.projectName },
  author: {
    label: "Author",
    of: (mergeRequest) => mergeRequest.author?.name,
    none: "Unknown",
  },
  reviewer: {
    label: "Reviewer",
    of: (mergeRequest) => mergeRequest.reviewers.map(({ name }) => name),
    none: "No reviewer",
  },
  target: {
    label: "Target branch",
    of: (mergeRequest) => mergeRequest.targetBranch,
  },
  marked: {
    label: "Marked as",
    of: (mergeRequest) => [
      ...(mergeRequest.stale ? ["Stale"] : []),
      ...(mergeRequest.environmentMerge
        ? [ENVIRONMENT_MERGE[mergeRequest.environmentMerge].label]
        : []),
    ],
    order: [
      "Stale",
      ENVIRONMENT_MERGE.deployment.label,
      ENVIRONMENT_MERGE.merge_down.label,
    ],
  },
} satisfies Record<string, Facet<MergeRequest>>;

const NONE: Array<MergeRequest> = [];

function MergeRequestsPage() {
  const mergeRequests = useMergeRequests();
  const projects = useProjects();
  const identity = useIdentity();
  // Which open ones would teach a second person a single-owner Area.
  const knowledge = useKnowledge();
  const [tab, setTab] = useState<Tab>("open");
  const [query, setQuery] = useState("");

  const view = mergeRequests.data;
  const me =
    identity.data?.gitlab.status === "ok"
      ? identity.data.gitlab.username
      : null;
  // The held up first, so the top of the list is where to look.
  const open = useMemo(
    () => [...(view?.open ?? NONE)].sort(byStatus(me)),
    [view?.open, me]
  );
  const merged = view?.merged ?? NONE;
  const inTab = tab === "merged" ? merged : open;
  const lookup = useRepositoryLookup();
  const facets = useMemo(() => {
    const { repository, category } = repositoryFacets<MergeRequest>(
      lookup,
      (mergeRequest) => mergeRequest.repositoryId
    );
    const { status, project, ...rest } = FACETS;
    // In the order the panel lists them: where it is, then who and what.
    return { status, project, repository, category, ...rest };
  }, [lookup]);
  const filters = useFilters(inTab, facets, lookup);
  // A review is suggested from the code; a Repository whose Merge Requests
  // are not listed here has none to suggest it for.
  const suggestions = useMemo(() => {
    const unlisted = new Set(
      (view?.excluded ?? []).map((repository) => repository.repositoryId)
    );
    return (knowledge.data?.suggestions ?? []).filter(
      (suggestion) => !unlisted.has(suggestion.repositoryId)
    );
  }, [knowledge.data?.suggestions, view?.excluded]);
  const filtered = filters.filtered;
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const shown =
    words.length === 0
      ? filtered
      : filtered.filter((mergeRequest) => {
          const text = [
            mergeRequest.title,
            mergeRequest.reference,
            mergeRequest.repositoryName,
            mergeRequest.sourceBranch,
            mergeRequest.targetBranch,
            mergeRequest.author?.name ?? "",
            ...mergeRequest.issueKeys,
          ]
            .join(" ")
            .toLowerCase();
          return words.every((word) => text.includes(word));
        });
  const nothingSetUp = projects.data?.length === 0;

  return (
    <Page
      // Wider than the other dashboards: this table has seven columns.
      className="max-w-7xl"
      title="Merge Requests"
      description="What each open Merge Request in your Projects is waiting on, and what was merged recently."
      freshness={view?.freshness}
    >
      {mergeRequests.isError ? (
        <QueryError
          error={mergeRequests.error}
          onRetry={() => void mergeRequests.refetch()}
        />
      ) : null}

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
              <TableFiltration filters={filters} size="sm" />
            </div>
          </div>

          <FilterResults
            filters={filters}
            shown={filtered.length}
            total={inTab.length}
            noun="Merge Requests"
          />

          {shown.length === 0 ? (
            <p className="text-muted-foreground text-sm">
              {inTab.length === 0
                ? tab === "merged"
                  ? "No Merge Request was merged in the last few weeks."
                  : "No Merge Requests are open."
                : filtered.length === 0
                  ? `None of the ${plural(inTab.length, "Merge Request")} here has all of these filters.`
                  : `No Merge Request here matches "${query.trim()}".`}
            </p>
          ) : (
            <>
              {tab === "open" ? (
                <ReviewSuggestions suggestions={suggestions} />
              ) : null}
              <Card className="gap-0 py-0">
                {tab === "open" ? (
                  <StatusSummary
                    mergeRequests={shown}
                    staleAfterDays={view.staleAfterDays}
                    className="border-b px-(--card-spacing) py-4"
                  />
                ) : null}
                <MergeRequestTable
                  mergeRequests={shown}
                  filters={filters}
                  issues={view.issues}
                  staleAfterDays={view.staleAfterDays}
                  state={tab === "merged" ? "merged" : "opened"}
                  me={me}
                />
              </Card>
            </>
          )}

          <ExcludedNote excluded={view.excluded} from="Merge Requests" />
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
