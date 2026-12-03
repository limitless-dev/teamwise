import { TriangleAlertIcon } from "lucide-react";

import type { JiraSourceWork, SourceBoard } from "@teamwise/contracts";
import { Alert, AlertDescription, AlertTitle } from "@teamwise/ui";

import { plural } from "@/lib/format";

import { OpenIssuesCard, SprintCard } from "./sprint-card";
import { sprintDates } from "./sprint-helpers";

function Board({ board }: { board: SourceBoard }) {
  if (board.boardType !== "scrum") {
    return (
      <OpenIssuesCard
        title={`${plural(board.openIssues.length, "open issue")} on ${board.boardName}`}
        reason="This board has no sprints, so its open issues are listed."
        issues={board.openIssues}
      />
    );
  }
  return (
    <div className="flex flex-col gap-3">
      {board.activeSprints.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          No sprint is active on the board {board.boardName}.
        </p>
      ) : (
        board.activeSprints.map((sprint) => (
          <SprintCard key={sprint.id} sprint={sprint} />
        ))
      )}
      {board.upcomingSprints.length > 0 ? (
        <p className="text-muted-foreground text-sm">
          <span className="text-foreground font-medium">Up next:</span>{" "}
          {board.upcomingSprints
            .map((sprint) => {
              const dates = sprintDates(sprint.startDate, sprint.endDate);
              return dates
                ? `${sprint.name} (${dates})`
                : `${sprint.name} (dates not set)`;
            })
            .join(", ")}
        </p>
      ) : null}
    </div>
  );
}

/** One Jira Source: its boards' sprints, or its open issues without them. */
export function SourceSection({ source }: { source: JiraSourceWork }) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline gap-x-2">
        <h3 className="text-base font-semibold">{source.name}</h3>
        <span className="text-muted-foreground text-xs">
          Jira Source: {source.kind === "BOARD" ? "board" : "project key"}{" "}
          <span className="font-mono">{source.externalId}</span>
        </span>
      </div>

      {source.problem ? (
        <Alert variant="warning">
          <TriangleAlertIcon />
          <AlertTitle>This Jira Source could not be read</AlertTitle>
          <AlertDescription>{source.problem}</AlertDescription>
        </Alert>
      ) : source.boards.length === 0 ? (
        <OpenIssuesCard
          title={plural(source.openIssues.length, "open issue")}
          reason="This Jira Source has no board, so its open issues are listed."
          issues={source.openIssues}
        />
      ) : (
        source.boards.map((board) => (
          <Board key={board.boardId} board={board} />
        ))
      )}
    </section>
  );
}
