import { useMemo } from "react";

import {
  DISCIPLINE_LABELS,
  type Member,
  type WorkloadPerson,
  type WorkloadView,
} from "@teamwise/contracts";
import {
  Avatar,
  Badge,
  Card,
  cn,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableSortHead,
} from "@teamwise/ui";

import { avatarSources } from "@/lib/avatars";
import {
  byMaybe,
  byText,
  useFilters,
  usePages,
  useSort,
  type Facet,
} from "@/hooks/use-table";
import {
  FilterResults,
  TableFiltration,
} from "@/components/dashboard/table-filters";
import { TablePager } from "@/components/dashboard/table-pager";
import {
  formatPoints,
  NO_WORK,
  tallyOpen,
  tallyTotal,
} from "@/components/sprints/sprint-helpers";
import { TallyBar, TallyLegend } from "@/components/sprints/tally-bar";

import { openCount, sayCount, shareOfUsual } from "./workload-helpers";

/** A person with what the filters go by, worked out once. */
interface Row {
  person: WorkloadPerson;
  projects: Array<string>;
  teams: Array<string>;
  disciplines: Array<string>;
}

const ABOVE = "Above their Usual";

const FACETS = {
  project: { label: "Project", of: (row) => row.projects },
  team: { label: "Team", of: (row) => row.teams, none: "In no Team" },
  discipline: {
    label: "Discipline",
    of: (row) => row.disciplines,
    none: "None said",
  },
  marks: {
    label: "Shows",
    of: ({ person }) => [
      ...(person.aboveUsual ? [ABOVE] : []),
      ...(person.blockedIssues > 0 ? ["Blocked work"] : []),
      ...(person.stalledIssues > 0 ? ["Stalled work"] : []),
      ...(openCount(person) === 0 ? ["Nothing in hand"] : []),
    ],
    order: [ABOVE, "Blocked work", "Stalled work", "Nothing in hand"],
  },
} satisfies Record<string, Facet<Row>>;

/** A heading over one small number: its words may wrap, so it stays narrow. */
const NARROW = "w-20 text-end leading-tight whitespace-normal";

/** A count that is quiet at zero and coloured when there is something. */
function Count({ value, tone }: { value: number; tone?: "red" | "amber" }) {
  return (
    <span
      className={cn(
        "tabular-nums",
        value === 0
          ? "text-muted-foreground"
          : tone === "red"
            ? "text-destructive font-medium"
            : tone === "amber"
              ? "text-warning font-medium"
              : null
      )}
    >
      {value}
    </span>
  );
}

/**
 * What each person is carrying across every Project, the heaviest load
 * first: one row a person, with what they hold beside their own Usual and
 * what the next sprint already gives them. A row opens the person's panel.
 */
export function PeopleTable({
  view,
  members,
  onOpen,
}: {
  view: WorkloadView;
  members: Array<Member>;
  onOpen: (personId: string) => void;
}) {
  const rows = useMemo(() => {
    const several = view.projects.length > 1;
    const projectName = new Map(
      view.projects.map((project) => [project.projectId, project.projectName])
    );
    // Two Projects may each have a "Backend" Team; the Project tells them apart.
    const teamName = new Map(
      view.projects.flatMap((project) =>
        project.teams.map(
          (team) =>
            [
              team.teamId,
              several
                ? `${project.projectName}: ${team.teamName}`
                : team.teamName,
            ] as const
        )
      )
    );
    const memberById = new Map(members.map((member) => [member.id, member]));
    return view.people.map((person): Row => ({
      person,
      projects: person.projectIds.flatMap((id) => projectName.get(id) ?? []),
      teams: person.teamIds.flatMap((id) => teamName.get(id) ?? []),
      disciplines: (
        (person.memberId && memberById.get(person.memberId)?.disciplines) ||
        []
      ).map((discipline) => DISCIPLINE_LABELS[discipline]),
    }));
  }, [view.people, view.projects, members]);

  const filters = useFilters(rows, FACETS);
  const { sorted, head } = useSort(filters.filtered, {
    person: (a, b) => byText(a.person.displayName, b.person.displayName),
    open: (a, b) => openCount(a.person) - openCount(b.person),
    usual: (a, b) =>
      byMaybe(shareOfUsual(a.person), shareOfUsual(b.person), (x, y) => x - y),
    planned: (a, b) =>
      a.person.plannedNext.length - b.person.plannedNext.length,
  });
  const pages = usePages(sorted, 10, "workload");

  // Every bar is drawn to the same scale: the most anyone holds.
  const most = Math.max(
    0,
    ...view.people.map((person) => tallyTotal(person.issueTally))
  );
  const showPoints = view.people.some((person) => person.pointTally !== null);
  const showQa = view.people.some((person) => person.toTest.length > 0);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        {most > 0 ? <TallyLegend order="load" /> : <span />}
        <TableFiltration filters={filters} />
      </div>
      <FilterResults
        filters={filters}
        shown={sorted.length}
        total={rows.length}
        noun="people"
      />
      <Card className="gap-0 py-0">
        <Table aria-label="Workload, person by person">
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableSortHead
                className="min-w-44 ps-(--card-spacing)"
                {...head("person")}
              >
                Person
              </TableSortHead>
              <TableSortHead {...head("open")}>Open issues</TableSortHead>
              <TableSortHead {...head("usual")}>
                Against their Usual
              </TableSortHead>
              <TableSortHead className="text-end" {...head("planned")}>
                Planned next
              </TableSortHead>
              {showPoints ? (
                <TableHead className={NARROW}>Open points</TableHead>
              ) : null}
              {showQa ? (
                <TableHead className={NARROW}>To test</TableHead>
              ) : null}
              <TableHead className={NARROW}>Stalled</TableHead>
              <TableHead className={NARROW}>Blocked</TableHead>
              <TableHead className={NARROW}>Open Merge Requests</TableHead>
              <TableHead className={cn(NARROW, "pe-(--card-spacing)")}>
                Reviews waiting
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sorted.length === 0 ? (
              <TableRow className="hover:bg-transparent">
                <TableCell
                  colSpan={8 + (showPoints ? 1 : 0) + (showQa ? 1 : 0)}
                  className="text-muted-foreground px-(--card-spacing) py-4"
                >
                  Nobody here has all of these filters.
                </TableCell>
              </TableRow>
            ) : null}
            {pages.visible.map(({ person, teams }) => {
              const open = openCount(person);
              return (
                <TableRow key={person.id}>
                  <TableHead
                    scope="row"
                    className="text-foreground h-auto py-2 ps-(--card-spacing) text-sm font-normal whitespace-normal"
                  >
                    <span className="flex items-center gap-2">
                      <Avatar
                        name={person.displayName}
                        src={avatarSources({
                          gitlab: person.gitlabUsername,
                          jira: person.jiraUsername,
                        })}
                        size="sm"
                      />
                      <span className="min-w-0">
                        <button
                          type="button"
                          className="focus-visible:focus-ring rounded-sm text-start font-medium underline-offset-4 outline-none hover:underline"
                          onClick={() => {
                            onOpen(person.id);
                          }}
                        >
                          {person.displayName}
                        </button>
                        <span className="text-muted-foreground block text-xs">
                          {person.memberId === null
                            ? "Not recorded as a Member"
                            : teams.length > 0
                              ? teams.join(", ")
                              : "In no Team"}
                        </span>
                      </span>
                    </span>
                  </TableHead>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <span
                        className={cn(
                          "w-6 text-end text-base tabular-nums",
                          open === 0 ? "text-muted-foreground" : "font-semibold"
                        )}
                      >
                        {open}
                      </span>
                      <TallyBar
                        tally={person.issueTally}
                        order="load"
                        of={most}
                        className="w-24 xl:w-32"
                      />
                    </div>
                  </TableCell>
                  <TableCell>
                    {person.usual === null || person.held === null ? (
                      <span className="text-muted-foreground text-xs">
                        No Usual yet
                      </span>
                    ) : (
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="whitespace-nowrap">
                          <span
                            className={cn(
                              "tabular-nums",
                              person.aboveUsual && "font-semibold"
                            )}
                          >
                            {person.held}
                          </span>
                          <span className="text-muted-foreground">
                            , usually {sayCount(person.usual)}
                          </span>
                        </span>
                        {person.aboveUsual ? (
                          <Badge variant="warning">Above</Badge>
                        ) : null}
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="text-end">
                    <Count value={person.plannedNext.length} />
                  </TableCell>
                  {showPoints ? (
                    <TableCell className="text-end">
                      <Count
                        value={Number(
                          formatPoints(tallyOpen(person.pointTally ?? NO_WORK))
                        )}
                      />
                    </TableCell>
                  ) : null}
                  {showQa ? (
                    <TableCell className="text-end">
                      <Count value={person.toTest.length} />
                    </TableCell>
                  ) : null}
                  <TableCell className="text-end">
                    <Count value={person.stalledIssues} tone="amber" />
                  </TableCell>
                  <TableCell className="text-end">
                    <Count value={person.blockedIssues} tone="red" />
                  </TableCell>
                  <TableCell className="text-end">
                    <Count value={person.openMergeRequests} />
                  </TableCell>
                  <TableCell className="pe-(--card-spacing) text-end">
                    <Count value={person.reviewsWaiting} />
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
        <TablePager pages={pages} noun="people" />
      </Card>
    </div>
  );
}
