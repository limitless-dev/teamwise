import type { ReleasesView } from "@teamwise/contracts";
import { Card, Metric, MetricPeriod, MetricValue } from "@teamwise/ui";

import { plural } from "@/lib/format";

import { countReleases, RECENT_DAYS, WINDOW_DAYS } from "./release-counts";
import { ReleaseStrip } from "./release-strip";

function Count({ value, label }: { value: number; label: string }) {
  return (
    <Metric variant="plain" className="gap-1">
      <MetricValue>{value}</MetricValue>
      <MetricPeriod>{label}</MetricPeriod>
    </Metric>
  );
}

/** Per Project: how many Releases were made lately, across its Repositories. */
export function ReleaseTotals({
  projects,
}: {
  projects: ReleasesView["projects"];
}) {
  return (
    <section aria-label="Releases made" className="grid gap-3 md:grid-cols-2">
      {projects.map((project) => {
        const counts = countReleases(project.repositories);
        return (
          <Card key={project.projectId} className="gap-4 p-4">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <h2 className="text-base font-semibold">{project.projectName}</h2>
              <span className="text-muted-foreground text-xs tabular-nums">
                Releases made, across{" "}
                {plural(
                  project.repositories.length,
                  "Repository",
                  "Repositories"
                )}
              </span>
            </div>
            <div className="flex gap-8">
              <Count
                value={counts.recent}
                label={`in the last ${RECENT_DAYS} days`}
              />
              <Count
                value={counts.window}
                label={`in the last ${WINDOW_DAYS} days`}
              />
            </div>
            <ReleaseStrip daysAgo={counts.daysAgo} />
            {counts.undated > 0 ? (
              <p className="text-muted-foreground text-xs tabular-nums">
                {plural(counts.undated, "Release")} without a date{" "}
                {counts.undated === 1 ? "is" : "are"} not counted here.
              </p>
            ) : null}
          </Card>
        );
      })}
    </section>
  );
}
