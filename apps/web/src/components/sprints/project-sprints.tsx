import { Link } from "@tanstack/react-router";
import { UserRoundXIcon } from "lucide-react";

import type { ProjectSprints as ProjectSprintsData } from "@teamwise/contracts";

import { plural } from "@/lib/format";
import { RiskNotes } from "@/components/ai/risk-notes";
import { ProjectHeading } from "@/components/dashboard/markers";

import { SourceSection } from "./source-section";
import { tallyTotal } from "./sprint-helpers";
import { TallyLegend } from "./tally-bar";
import { WorkloadTable } from "./workload-table";

/** Everything about one Project's sprints, then who is carrying what. */
export function ProjectSprints({
  project,
  headingHidden = false,
}: {
  project: ProjectSprintsData;
  /** True when something else on screen, such as a tab, names the Project. */
  headingHidden?: boolean;
}) {
  const people = project.teams.flatMap((team) => team.members);
  const most = Math.max(
    0,
    ...people.map((person) => tallyTotal(person.issueTally))
  );
  const showPoints = people.some((person) => person.pointTally !== null);
  const showQa = people.some((person) => person.qaIssueKeys.length > 0);
  return (
    <div className="flex flex-col gap-8">
      {headingHidden ? (
        <>
          <h2 className="sr-only">{project.projectName}</h2>
          <RiskNotes project={project} />
        </>
      ) : (
        <div className="flex flex-col gap-3">
          <ProjectHeading name={project.projectName} />
          <RiskNotes project={project} />
        </div>
      )}

      {project.sources.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          {project.projectName} has no Jira Source, so there are no sprints or
          issues to show.{" "}
          <Link
            to="/settings/projects/$projectId"
            params={{ projectId: project.projectId }}
            className="text-foreground underline underline-offset-4"
          >
            Add a Jira Source
          </Link>
        </p>
      ) : (
        project.sources.map((source) => (
          <SourceSection key={source.jiraSourceId} source={source} />
        ))
      )}

      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
          <div className="space-y-1">
            <h3 className="text-base font-semibold">Workload</h3>
            <p className="text-muted-foreground max-w-prose text-sm text-pretty">
              What each person holds in the active sprints and on boards without
              sprints, Sub-tasks included. The heaviest load is listed first,
              and every bar is drawn to the same scale.
            </p>
          </div>
          {most > 0 ? <TallyLegend order="load" /> : null}
        </div>

        {project.unassigned > 0 ? (
          <p className="text-warning flex items-center gap-1.5 text-sm">
            <UserRoundXIcon aria-hidden className="size-4 shrink-0" />
            <span>
              {plural(project.unassigned, "issue")}{" "}
              {project.unassigned === 1 ? "has" : "have"} nobody assigned.
            </span>
          </p>
        ) : null}

        {project.teams.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            Nobody has work in this Project yet, and it has no Teams.{" "}
            <Link
              to="/settings/projects/$projectId"
              params={{ projectId: project.projectId }}
              className="text-foreground underline underline-offset-4"
            >
              Add a Team
            </Link>
          </p>
        ) : (
          project.teams.map((team) => (
            <WorkloadTable
              key={team.teamId ?? "none"}
              team={team}
              most={most}
              showPoints={showPoints}
              showQa={showQa}
            />
          ))
        )}
      </section>
    </div>
  );
}
