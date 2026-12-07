import { useState } from "react";

import { RESOLVED_WEEKS, type BoardOutcomes } from "@teamwise/contracts";
import {
  Card,
  CardAction,
  CardDescription,
  CardHeader,
  CardTitle,
  cn,
  ContentSwitcher,
  ContentSwitcherItem,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tabs,
} from "@teamwise/ui";

import { formatDate } from "@/lib/format";

import {
  outcomeIn,
  periodName,
  sayCount,
  shortNames,
  weekLabel,
  type OutcomeUnit,
} from "./workload-helpers";

/** The height the tallest column is drawn at, in pixels. */
const TALLEST = 56;

/**
 * What a Project and each of its Teams finished on one board, period by
 * period: closed sprints, or weeks for a board without sprints. Every
 * column is drawn to one scale, with what was Carried over in the warning
 * tone on top of what was finished, and both numbers written under it.
 */
export function BoardOutcomesCard({ board }: { board: BoardOutcomes }) {
  const hasPoints = board.rows.some((row) =>
    row.outcomes.some((outcome) => outcome.finishedPoints !== null)
  );
  const [chosen, setChosen] = useState<OutcomeUnit>("issues");
  const unit: OutcomeUnit = hasPoints ? chosen : "issues";
  const weekly = board.by === "weeks";

  const labels = weekly
    ? board.periods.map(weekLabel)
    : shortNames(board.periods.map((period) => period.name));
  const read = (outcome: BoardOutcomes["rows"][number]["outcomes"][number]) =>
    outcomeIn(outcome, unit);
  const top = Math.max(
    1,
    ...board.rows.flatMap((row) =>
      row.outcomes.map((outcome) => {
        const { finished, carriedOver } = read(outcome);
        return finished + (carriedOver ?? 0);
      })
    )
  );
  const height = (count: number) =>
    count === 0 ? 0 : Math.max(2, Math.round((count / top) * TALLEST));
  const nothing = board.rows.every((row) =>
    row.outcomes.every(
      (outcome) => outcome.finished + (outcome.carriedOver ?? 0) === 0
    )
  );
  const title =
    board.boardName === board.projectName
      ? board.projectName
      : `${board.projectName} · ${board.boardName}`;

  return (
    <Card className="gap-4 pb-0">
      <CardHeader>
        <CardTitle>
          <h3>{title}</h3>
        </CardTitle>
        <CardDescription className="max-w-prose text-pretty">
          {weekly
            ? `This board has no sprints, so what was finished is counted week by week over the last ${RESOLVED_WEEKS} weeks, from when Jira says each issue was resolved.`
            : "What was finished in each closed sprint, and what was Carried over into a later one. Stories, tasks and bugs are counted, not the Sub-tasks under them."}
        </CardDescription>
        {hasPoints ? (
          <CardAction>
            <Tabs
              value={unit}
              onValueChange={(value) => {
                setChosen(value as OutcomeUnit);
              }}
            >
              <ContentSwitcher size="sm" aria-label="Counted in">
                <ContentSwitcherItem value="issues">Issues</ContentSwitcherItem>
                <ContentSwitcherItem value="points">Points</ContentSwitcherItem>
              </ContentSwitcher>
            </Tabs>
          </CardAction>
        ) : null}
      </CardHeader>

      {board.periods.length === 0 ? (
        <p className="text-muted-foreground px-(--card-spacing) pb-4 text-sm">
          No sprint of this board has closed yet, or none could be read.
        </p>
      ) : weekly && nothing ? (
        <p className="text-muted-foreground max-w-prose px-(--card-spacing) pb-4 text-sm text-pretty">
          Jira lists nothing resolved here in the last {RESOLVED_WEEKS} weeks.
          If work was finished in that time, the workflow of this board sets no
          resolution, and there is nothing to count from.
        </p>
      ) : (
        <div>
          <ul className="text-muted-foreground flex flex-wrap gap-x-4 gap-y-1 px-(--card-spacing) pb-3 text-xs">
            <li className="inline-flex items-center gap-1.5">
              <span aria-hidden className="bg-chart-brand-2 size-2" />
              Finished
            </li>
            {weekly ? null : (
              <li className="inline-flex items-center gap-1.5">
                <span aria-hidden className="bg-warning-solid size-2" />
                Carried over
              </li>
            )}
            <li>
              Under each column: {weekly ? "" : "finished, then Carried over, "}
              in {unit === "points" ? "story points" : "issues"}.
            </li>
          </ul>
          <Table
            aria-label={`Finished and Carried over: ${title}`}
            className="min-w-160 table-fixed"
          >
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-44 ps-(--card-spacing)">
                  <span className="sr-only">Team</span>
                </TableHead>
                {board.periods.map((period, index) => (
                  <TableHead
                    key={period.id}
                    title={`${periodName(period)}${!weekly && period.endDate ? `, closed ${formatDate(period.endDate)}` : ""}`}
                    className="px-1 text-center text-xs font-normal last:pe-(--card-spacing)"
                  >
                    <span aria-hidden>{labels[index]}</span>
                    <span className="sr-only">{periodName(period)}</span>
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {board.rows.map((row) => (
                <TableRow key={row.teamId ?? row.name} className="align-bottom">
                  <TableHead
                    scope="row"
                    className={cn(
                      "text-foreground h-auto py-3 ps-(--card-spacing) text-sm whitespace-normal",
                      row.whole ? "font-semibold" : "font-normal"
                    )}
                  >
                    {row.name}
                    {row.whole ? (
                      <span className="text-muted-foreground block text-xs font-normal">
                        The whole Project
                      </span>
                    ) : null}
                  </TableHead>
                  {row.outcomes.map((outcome, index) => {
                    const { finished, carriedOver } = read(outcome);
                    return (
                      <TableCell
                        key={board.periods[index]!.id}
                        className="px-1 py-3 text-center last:pe-(--card-spacing)"
                      >
                        <span
                          aria-hidden
                          className="mx-auto flex w-6 flex-col justify-end"
                          style={{ height: TALLEST }}
                        >
                          <span
                            className="bg-warning-solid"
                            style={{ height: height(carriedOver ?? 0) }}
                          />
                          <span
                            className="bg-chart-brand-2"
                            style={{ height: height(finished) }}
                          />
                          {finished + (carriedOver ?? 0) === 0 ? (
                            <span className="bg-chart-grid h-0.5" />
                          ) : null}
                        </span>
                        <span className="mt-1 block text-xs tabular-nums">
                          <span
                            className={cn(
                              finished === 0
                                ? "text-muted-foreground"
                                : "font-medium"
                            )}
                          >
                            {sayCount(finished)}
                          </span>
                          <span className="sr-only"> finished</span>
                          {carriedOver === null ? null : (
                            <>
                              <span
                                className={cn(
                                  "block",
                                  carriedOver === 0
                                    ? "text-muted-foreground"
                                    : "text-warning font-medium"
                                )}
                              >
                                {sayCount(carriedOver)}
                              </span>
                              <span className="sr-only"> Carried over</span>
                            </>
                          )}
                        </span>
                      </TableCell>
                    );
                  })}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </Card>
  );
}
