import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  CalendarClockIcon,
  LayersIcon,
  SettingsIcon,
  TrendingUpIcon,
  UserRoundXIcon,
} from "lucide-react";

import type { WorkloadView } from "@teamwise/contracts";
import {
  Button,
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  Metric,
  MetricLabel,
  MetricPeriod,
  MetricValue,
  Skeleton,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@teamwise/ui";

import { plural } from "@/lib/format";
import { useWorkload, workloadQueryOptions } from "@/hooks/api/use-dashboards";
import { useMembers } from "@/hooks/api/use-members";
import { Page } from "@/components/layout/page";
import { QueryError } from "@/components/layout/query-error";
import { BoardOutcomesCard } from "@/components/workload/board-outcomes";
import { PeopleTable } from "@/components/workload/people-table";
import { openCount } from "@/components/workload/workload-helpers";
import {
  WorkloadPanel,
  type PanelSubject,
} from "@/components/workload/workload-panel";

type View = "people" | "teams";

/** The four figures above the People view. All of them are about now. */
function Figures({
  view,
  onShowNobody,
}: {
  view: WorkloadView;
  onShowNobody: () => void;
}) {
  const holding = view.people.filter((person) => openCount(person) > 0);
  const open = view.people.reduce((sum, person) => sum + openCount(person), 0);
  const withUsual = view.people.filter((person) => person.usual !== null);
  const above = withUsual.filter((person) => person.aboveUsual);
  const planned = view.people.reduce(
    (sum, person) => sum + person.plannedNext.length,
    0
  );

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Metric>
        <MetricLabel>
          <LayersIcon aria-hidden />
          Open issues held
        </MetricLabel>
        <MetricValue>{open}</MetricValue>
        <MetricPeriod>
          {holding.length === 0
            ? "Nobody holds open work"
            : `by ${plural(holding.length, "person", "people")}, Sub-tasks included`}
        </MetricPeriod>
      </Metric>
      <Metric>
        <MetricLabel>
          <TrendingUpIcon aria-hidden />
          Above their Usual
        </MetricLabel>
        <MetricValue className={above.length > 0 ? "text-warning" : undefined}>
          {above.length}
        </MetricValue>
        <MetricPeriod>
          {withUsual.length === 0
            ? "Nobody has a Usual yet"
            : `of ${plural(withUsual.length, "person", "people")} with a Usual`}
        </MetricPeriod>
      </Metric>
      <Metric>
        <MetricLabel>
          <UserRoundXIcon aria-hidden />
          Nobody assigned
        </MetricLabel>
        <MetricValue
          className={view.unassigned.length > 0 ? "text-warning" : undefined}
        >
          {view.unassigned.length}
        </MetricValue>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <MetricPeriod>
            {view.unassigned.length === 1 ? "open issue" : "open issues"} in
            work under way
          </MetricPeriod>
          {view.unassigned.length > 0 ? (
            <Button size="xs" variant="outline" onClick={onShowNobody}>
              Show
            </Button>
          ) : null}
        </div>
      </Metric>
      <Metric>
        <MetricLabel>
          <CalendarClockIcon aria-hidden />
          Planned next
        </MetricLabel>
        <MetricValue>{planned}</MetricValue>
        <MetricPeriod>given to someone in the next sprint</MetricPeriod>
      </Metric>
    </div>
  );
}

function WorkloadPage() {
  const workload = useWorkload();
  const members = useMembers();
  const [shown, setShown] = useState<View>("people");
  const [subject, setSubject] = useState<PanelSubject | null>(null);

  const view = workload.data;

  return (
    <Page
      className="max-w-7xl"
      title="Workload"
      description={
        view
          ? `What each person is carrying across your Projects, set beside their own Usual: how many issues they held a sprint over the last ${view.usualSprints} closed sprints. It is marked from ${view.aboveUsualPercent}% of that. Nobody is set beside anybody else, and what was finished is said of Teams and Projects only.`
          : "What each person is carrying across your Projects, set beside their own Usual."
      }
      freshness={view?.freshness}
    >
      {workload.isError ? (
        <QueryError
          error={workload.error}
          onRetry={() => void workload.refetch()}
        />
      ) : null}

      {workload.isPending ? (
        <div className="flex flex-col gap-4">
          <Skeleton className="h-9 w-48" />
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-72 w-full" />
        </div>
      ) : !view ? null : view.projects.length === 0 ? (
        <Empty className="border border-dashed">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <SettingsIcon />
            </EmptyMedia>
            <EmptyTitle>No Projects yet</EmptyTitle>
            <EmptyDescription>
              Add a Project with a Jira Source, and Teams with Members, to see
              what each person is carrying.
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
          <Tabs
            className="gap-6"
            value={shown}
            onValueChange={(value) => {
              setShown(value as View);
            }}
          >
            <TabsList aria-label="View">
              <TabsTrigger value="people">
                People
                <span className="text-muted-foreground tabular-nums">
                  {view.people.length}
                </span>
              </TabsTrigger>
              <TabsTrigger value="teams">Teams</TabsTrigger>
            </TabsList>

            <TabsContent value="people" className="flex flex-col gap-6">
              <Figures
                view={view}
                onShowNobody={() => {
                  setSubject({ kind: "nobody" });
                }}
              />
              {view.people.length === 0 ? (
                <p className="text-muted-foreground text-sm">
                  Nobody holds work in your Projects yet, and they have no
                  Teams.{" "}
                  <Link
                    to="/settings/projects"
                    className="text-foreground underline underline-offset-4"
                  >
                    Add a Team
                  </Link>
                </p>
              ) : (
                <PeopleTable
                  view={view}
                  members={members.data ?? []}
                  onOpen={(id) => {
                    setSubject({ kind: "person", id });
                  }}
                />
              )}
            </TabsContent>

            <TabsContent value="teams" className="flex flex-col gap-6">
              <p className="text-muted-foreground max-w-prose text-sm text-pretty">
                What each Project and its Teams finished, and what they Carried
                over. An issue counts for the Team of whoever held it when
                teamwise read its sprint. How long work takes is not here yet.
              </p>
              {view.outcomes.length === 0 ? (
                <p className="text-muted-foreground text-sm">
                  Nothing of the past has been read yet. It is read with the
                  sprints, at the next refresh.
                </p>
              ) : (
                view.outcomes.map((board) => (
                  <BoardOutcomesCard
                    key={`${board.projectId}:${board.boardId ?? board.boardName}`}
                    board={board}
                  />
                ))
              )}
            </TabsContent>
          </Tabs>
          <WorkloadPanel
            subject={subject}
            view={view}
            members={members.data ?? []}
            onClose={() => {
              setSubject(null);
            }}
          />
        </>
      )}
    </Page>
  );
}

export const Route = createFileRoute("/workload")({
  loader: ({ context }) =>
    context.queryClient.ensureQueryData(workloadQueryOptions()),
  component: WorkloadPage,
});
