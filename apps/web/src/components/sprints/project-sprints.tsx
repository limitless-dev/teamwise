import { Link } from "@tanstack/react-router";
import { UserRoundXIcon } from "lucide-react";

import type { ProjectSprints as ProjectSprintsData } from "@teamwise/contracts";

import { plural } from "@/lib/format";
import { RiskNotes } from "@/components/ai/risk-notes";
import { ProjectHeading } from "@/components/dashboard/markers";

import { SourceSection } from "./source-section";

/**
 * Everything about one Project's sprints. What each person carries is on
 * the Workload page; the issues nobody holds are said here, where they can
 * be assigned.
 */
export function ProjectSprints({
  project,
  headingHidden = false,
}: {
  project: ProjectSprintsData;
  /** True when something else on screen, such as a tab, names the Project. */
  headingHidden?: boolean;
}) {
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

      {project.unassigned > 0 ? (
        <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm">
          <span className="text-warning inline-flex items-center gap-1.5">
            <UserRoundXIcon aria-hidden className="size-4 shrink-0" />
            {plural(project.unassigned, "issue")}{" "}
            {project.unassigned === 1 ? "has" : "have"} nobody assigned.
          </span>
          <Link
            to="/workload"
            className="text-foreground underline underline-offset-4"
          >
            See who has room
          </Link>
        </p>
      ) : null}
    </div>
  );
}
