import type { ReactNode } from "react";
import { BanIcon, TimerOffIcon, UserRoundXIcon } from "lucide-react";

import type { Sprint, SprintIssue, Tally } from "@teamwise/contracts";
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

/** One active sprint: how far along it is, what is in trouble, its issues. */
export function SprintCard({ sprint }: { sprint: Sprint }) {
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
            <IssueTable issues={issues} label={`Open issues: ${title}`} />
          </div>
        </>
      )}
    </Card>
  );
}
