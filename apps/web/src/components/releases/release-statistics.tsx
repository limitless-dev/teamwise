import { useMemo, useState } from "react";

import type { ReleasesView } from "@teamwise/contracts";
import {
  ContentSwitcher,
  ContentSwitcherItem,
  SelectInput,
  Tabs,
} from "@teamwise/ui";

import { plural } from "@/lib/format";

import { ReleaseFigures } from "./release-figures";
import { ReleasePatterns } from "./release-patterns";
import { ReleaseRhythm } from "./release-rhythm";
import {
  DEFAULT_PERIOD,
  periodOf,
  PERIODS,
  releaseStatistics,
  type PeriodKey,
} from "./release-stats";
import { sayDayYear } from "./release-words";

const ALL_PROJECTS = "all";
const REMEMBER = "teamwise.releases.period";

function readPeriod(): PeriodKey {
  try {
    const stored = localStorage.getItem(REMEMBER);
    return (
      PERIODS.find((period) => period.key === stored)?.key ?? DEFAULT_PERIOD
    );
  } catch {
    return DEFAULT_PERIOD;
  }
}

function writePeriod(period: PeriodKey) {
  try {
    localStorage.setItem(REMEMBER, period);
  } catch {
    // Without storage the screen opens on the usual period next time.
  }
}

/**
 * How often, how regularly and when Releases were made. One period and one
 * choice of Project scope every figure and chart here, so they always agree;
 * the browser remembers the period.
 */
export function ReleaseStatistics({
  projects,
}: {
  projects: ReleasesView["projects"];
}) {
  const [periodKey, setPeriodKey] = useState(readPeriod);
  const [projectId, setProjectId] = useState(ALL_PROJECTS);

  const period = periodOf(periodKey);
  // A Project chosen earlier may be gone after a refresh.
  const chosen = projects.find((project) => project.projectId === projectId);
  const counted = useMemo(
    () => (chosen ? [chosen] : projects),
    [chosen, projects]
  );
  const repositories = useMemo(
    () => counted.flatMap((project) => project.repositories),
    [counted]
  );
  const statistics = useMemo(
    () => releaseStatistics(repositories, periodKey),
    [repositories, periodKey]
  );
  const { shortBefore, undated } = statistics;

  return (
    <section aria-label="Release statistics" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <div className="flex max-w-full flex-col gap-2 sm:flex-row sm:items-center">
          <span id="release-period" className="text-sm">
            Releases made in
          </span>
          <Tabs
            value={periodKey}
            onValueChange={(value) => {
              const next = value as PeriodKey;
              setPeriodKey(next);
              writePeriod(next);
            }}
          >
            <ContentSwitcher
              size="sm"
              aria-labelledby="release-period"
              // Five choices are wider than a phone: there they scroll.
              className="overflow-x-auto"
            >
              {PERIODS.map((each) => (
                <ContentSwitcherItem key={each.key} value={each.key}>
                  {each.label}
                </ContentSwitcherItem>
              ))}
            </ContentSwitcher>
          </Tabs>
        </div>
        {projects.length > 1 ? (
          <SelectInput
            size="sm"
            aria-label="Count one Project"
            value={chosen ? projectId : ALL_PROJECTS}
            onValueChange={setProjectId}
            options={[
              { value: ALL_PROJECTS, label: "All Projects" },
              ...projects.map((project) => ({
                value: project.projectId,
                label: project.projectName,
              })),
            ]}
          />
        ) : null}
      </div>

      <ReleaseFigures
        statistics={statistics}
        period={period}
        repositories={repositories}
      />
      <ReleaseRhythm
        statistics={statistics}
        projects={counted}
        period={period}
      />
      <ReleasePatterns statistics={statistics} period={period} />

      {shortBefore || undated > 0 ? (
        <p className="text-muted-foreground text-xs text-pretty">
          {shortBefore
            ? `Teamwise reads only the newest Releases of a Repository. ${shortBefore.repositories.join(", ")} ${
                shortBefore.repositories.length === 1 ? "has" : "have"
              } older ones, so what is counted before ${sayDayYear(shortBefore.before)} falls short. `
            : null}
          {undated > 0
            ? `${plural(undated, "Release")} without a date ${
                undated === 1 ? "is" : "are"
              } not counted.`
            : null}
        </p>
      ) : null}
    </section>
  );
}
