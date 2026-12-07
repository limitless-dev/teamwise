import type { ReactNode } from "react";
import { BanIcon, TimerOffIcon, UserRoundXIcon } from "lucide-react";

import type {
  Sprint,
  SprintIssue,
  Tally,
  UpcomingSprint,
} from "@teamwise/contracts";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@teamwise/ui";

import { plural } from "@/lib/format";

import { TroubleCount } from "./issue-markers";
import { IssueTable } from "./issue-table";
import {
  countOpenTrouble,
  formatPoints,
  sprintDates,
  sprintTimeLeft,
  tallyTotal,
  withoutSubtasks,
  type MoveTarget,
} from "./sprint-helpers";
import { TallyBar, TallyLegend } from "./tally-bar";

function Progress({
  title,
  tally,
  total,
}: {
  title: string;
  tally: Tally;
  total: string;
}) {
  return (
    <div className="min-w-0 space-y-1.5">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-sm font-medium">{title}</span>
        <span className="text-muted-foreground text-xs tabular-nums">
          {total}
        </span>
      </div>
      <TallyBar tally={tally} />
      <TallyLegend tally={tally} />
    </div>
  );
}

function Trouble({ issues }: { issues: Array<SprintIssue> }) {
  const trouble = countOpenTrouble(issues);
  return (
    <div className="flex flex-wrap gap-x-5 gap-y-1">
      <TroubleCount
        count={trouble.blocked}
        label="blocked"
        tone="red"
        icon={BanIcon}
      />
      <TroubleCount
        count={trouble.stalled}
        label="stalled"
        tone="amber"
        icon={TimerOffIcon}
      />
      <TroubleCount
        count={trouble.unassigned}
        label="unassigned"
        tone="amber"
        icon={UserRoundXIcon}
      />
    </div>
  );
}

/** "5 issues, 13 points": what a plan holds, Sub-tasks not counted. */
function planSize(issues: Array<SprintIssue>): string {
  const planned = withoutSubtasks(issues);
  const points = planned.reduce((sum, issue) => sum + (issue.points ?? 0), 0);
  const unestimated = planned.filter((issue) => issue.points === null).length;
  return [
    plural(planned.length, "issue"),
    ...(points > 0 ? [`${formatPoints(points)} points`] : []),
    ...(points > 0 && unestimated > 0
      ? [`${unestimated} without an estimate`]
      : []),
  ].join(", ");
}

/** One active sprint: how far along it is, what is in trouble, its issues. */
export function SprintCard({
  sprint,
  moveTargets,
}: {
  sprint: Sprint;
  moveTargets: Array<MoveTarget>;
}) {
  const dates = sprintDates(sprint.startDate, sprint.endDate);
  const left = sprintTimeLeft(sprint.endDate);
  const points = sprint.pointTally;

  return (
    <Card className="gap-4 pb-0">
      <CardHeader>
        <CardTitle>
          <h4>{sprint.name}</h4>
        </CardTitle>
        <CardDescription className="flex flex-wrap gap-x-1.5">
          <span>{dates ?? "No dates set"}</span>
          {left ? (
            <span
              className={
                left.overdue
                  ? "text-warning font-medium"
                  : "text-foreground font-medium"
              }
            >
              · {left.label}
            </span>
          ) : null}
        </CardDescription>
        {sprint.goal ? (
          <p className="text-sm text-pretty">
            <span className="text-muted-foreground">Goal:</span> {sprint.goal}
          </p>
        ) : null}
      </CardHeader>
      <CardContent className="gap-4">
        <div className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
          <Progress
            title="Issues"
            tally={sprint.issueTally}
            total={plural(tallyTotal(sprint.issueTally), "issue")}
          />
          {points ? (
            <Progress
              title="Story points"
              tally={points}
              total={`${formatPoints(tallyTotal(points))} points`}
            />
          ) : null}
        </div>
        <Trouble issues={sprint.issues} />
      </CardContent>
      {sprint.issues.length === 0 ? (
        <p className="text-muted-foreground border-t px-(--card-spacing) py-4 text-sm">
          This sprint has no issues.
        </p>
      ) : (
        <div className="border-t">
          <IssueTable
            issues={sprint.issues}
            label={`Issues in ${sprint.name}`}
            moveTargets={moveTargets}
          />
        </div>
      )}
    </Card>
  );
}

/** A sprint that has not started: what is planned into it so far. */
export function UpcomingSprintCard({
  sprint,
  moveTargets,
}: {
  sprint: UpcomingSprint;
  moveTargets: Array<MoveTarget>;
}) {
  const dates = sprintDates(sprint.startDate, sprint.endDate);
  return (
    <Card className="gap-4 pb-0">
      <CardHeader>
        <CardTitle>
          <h4>
            <span className="text-muted-foreground font-normal">Up next:</span>{" "}
            {sprint.name}
          </h4>
        </CardTitle>
        <CardDescription>
          {dates ?? "No dates set"} · {planSize(sprint.issues)} planned
        </CardDescription>
      </CardHeader>
      {sprint.issues.length === 0 ? (
        <p className="text-muted-foreground border-t px-(--card-spacing) py-4 text-sm">
          Nothing is planned into this sprint yet.
        </p>
      ) : (
        <div className="border-t">
          <IssueTable
            issues={sprint.issues}
            label={`Issues planned for ${sprint.name}`}
            moveTargets={moveTargets}
          />
        </div>
      )}
    </Card>
  );
}

/** A scrum board's Backlog: open issues in no sprint, in the board's order. */
export function BacklogCard({
  boardName,
  issues,
  total,
  moveTargets,
}: {
  boardName: string;
  issues: Array<SprintIssue>;
  /** How many Jira says there are, which can be more than were read. */
  total: number;
  moveTargets: Array<MoveTarget>;
}) {
  const read = withoutSubtasks(issues).length;
  return (
    <Card className="gap-4 pb-0">
      <CardHeader>
        <CardTitle>
          <h4>Backlog</h4>
        </CardTitle>
        <CardDescription>
          {issues.length === 0
            ? `Open issues of ${boardName} that are in no sprint.`
            : `${planSize(issues)} on ${boardName}, in no sprint, in the board's own order.`}
          {total > read ? ` The first ${read} of ${total} are shown.` : null}
        </CardDescription>
      </CardHeader>
      {issues.length === 0 ? (
        <p className="text-muted-foreground border-t px-(--card-spacing) py-4 text-sm">
          The Backlog is empty.
        </p>
      ) : (
        <div className="border-t">
          <IssueTable
            issues={issues}
            label={`Backlog of ${boardName}`}
            moveTargets={moveTargets}
          />
        </div>
      )}
    </Card>
  );
}

/** The open issues of a board, or of a Jira Source, that has no sprints. */
export function OpenIssuesCard({
  title,
  reason,
  issues,
}: {
  title: string;
  /** Why there is a list here instead of a sprint. */
  reason: ReactNode;
  issues: Array<SprintIssue>;
}) {
  return (
    <Card className="gap-4 pb-0">
      <CardHeader>
        <CardTitle>
          <h4>{title}</h4>
        </CardTitle>
        <CardDescription>{reason}</CardDescription>
      </CardHeader>
      {issues.length === 0 ? (
        <p className="text-muted-foreground border-t px-(--card-spacing) py-4 text-sm">
          No open issues.
        </p>
      ) : (
        <>
          <CardContent>
            <Trouble issues={issues} />
          </CardContent>
          <div className="border-t">
            {/* Read by latest change, not in an order of Jira's own. */}
            <IssueTable
              issues={issues}
              label={`Open issues: ${title}`}
              order="attention"
            />
          </div>
        </>
      )}
    </Card>
  );
}
