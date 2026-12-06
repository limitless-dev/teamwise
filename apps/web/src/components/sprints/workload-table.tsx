import type { TeamWorkload, Workload } from "@teamwise/contracts";
import {
  Avatar,
  Card,
  CardHeader,
  CardTitle,
  cn,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@teamwise/ui";

import { usePages } from "@/hooks/use-table";
import { TablePager } from "@/components/dashboard/table-pager";

import { formatPoints, NO_WORK, tallyOpen, tallyTotal } from "./sprint-helpers";
import { TallyBar } from "./tally-bar";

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

function MemberRow({
  member,
  most,
  showPoints,
  showQa,
}: {
  member: Workload;
  /** The largest issue count anyone in the Project has: the bars' full width. */
  most: number;
  showPoints: boolean;
  showQa: boolean;
}) {
  const open = tallyOpen(member.issueTally);
  return (
    <TableRow>
      <TableHead
        scope="row"
        className="text-foreground h-auto py-2 ps-(--card-spacing) text-sm font-normal whitespace-normal"
      >
        <span className="flex items-center gap-2">
          <Avatar name={member.displayName} size="sm" />
          <span>
            <span className="font-medium">{member.displayName}</span>
            {member.memberId === null ? (
              <span className="text-muted-foreground block text-xs">
                Not recorded as a Member
              </span>
            ) : null}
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
            tally={member.issueTally}
            order="load"
            of={most}
            className="w-32 sm:w-44"
          />
        </div>
      </TableCell>
      {showPoints ? (
        <TableCell className="text-end">
          <Count
            value={Number(
              formatPoints(tallyOpen(member.pointTally ?? NO_WORK))
            )}
          />
        </TableCell>
      ) : null}
      {showQa ? (
        <TableCell className="text-end">
          <Count value={member.qaIssueKeys.length} />
        </TableCell>
      ) : null}
      <TableCell className="text-end">
        <Count value={member.stalledIssues} tone="amber" />
      </TableCell>
      <TableCell className="text-end">
        <Count value={member.blockedIssues} tone="red" />
      </TableCell>
      <TableCell className="text-end">
        <Count value={member.openMergeRequests} />
      </TableCell>
      <TableCell className="pe-(--card-spacing) text-end">
        <Count value={member.reviewsWaiting} />
      </TableCell>
    </TableRow>
  );
}

/** What each person in one Team is carrying, heaviest load first. */
export function WorkloadTable({
  team,
  most,
  showPoints,
  showQa,
}: {
  team: TeamWorkload;
  most: number;
  showPoints: boolean;
  /** Whether anyone in the Project is the QA of an open issue. */
  showQa: boolean;
}) {
  const members = [...team.members].sort(
    (a, b) =>
      tallyOpen(b.issueTally) - tallyOpen(a.issueTally) ||
      tallyTotal(b.issueTally) - tallyTotal(a.issueTally) ||
      a.displayName.localeCompare(b.displayName)
  );

  const pages = usePages(members, 10, "workload");

  return (
    <Card className="gap-2 pb-0">
      <CardHeader>
        <CardTitle>
          <h4>{team.teamName}</h4>
        </CardTitle>
      </CardHeader>
      {members.length === 0 ? (
        <p className="text-muted-foreground px-(--card-spacing) pb-4 text-sm">
          This Team has no Members yet.
        </p>
      ) : (
        <div>
          <Table aria-label={`Workload: ${team.teamName}`}>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-1/4 ps-(--card-spacing)">
                  {team.teamId === null ? "Person" : "Member"}
                </TableHead>
                <TableHead>Open issues</TableHead>
                {showPoints ? (
                  <TableHead className="text-end">Open points</TableHead>
                ) : null}
                {showQa ? (
                  <TableHead className="text-end">To test</TableHead>
                ) : null}
                <TableHead className="text-end">Stalled</TableHead>
                <TableHead className="text-end">Blocked</TableHead>
                <TableHead className="text-end">Open Merge Requests</TableHead>
                <TableHead className="pe-(--card-spacing) text-end">
                  Reviews waiting
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pages.visible.map((member) => (
                <MemberRow
                  key={member.memberId ?? member.displayName}
                  member={member}
                  most={most}
                  showPoints={showPoints}
                  showQa={showQa}
                />
              ))}
            </TableBody>
          </Table>
          <TablePager
            pages={pages}
            noun={team.teamId === null ? "people" : "Members"}
          />
        </div>
      )}
    </Card>
  );
}
