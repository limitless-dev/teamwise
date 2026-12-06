import { Injectable } from "@nestjs/common";

import type {
  PackageVulnerabilities,
  RepositoryVulnerabilities,
  Severity,
  SeverityCounts,
  Vulnerability,
  VulnerabilityState,
} from "@teamwise/contracts";

import { GitlabClient } from "../integrations/gitlab/gitlab.client";
import {
  readVulnerabilities,
  type ReadVulnerability,
} from "../integrations/gitlab/vulnerability-reader";
import { PARALLEL, type Collected, type Collector } from "./collector";
import { mapLimit, ProblemLog, toIso } from "./helpers";
import type { VulnerabilitiesSnapshot } from "./snapshots";
import { gitlabRef, repositoriesRead, type Workspace } from "./workspace";

const SEVERITIES: Severity[] = ["critical", "high", "medium", "low", "other"];
const noCounts = (): SeverityCounts => ({
  critical: 0,
  high: 0,
  medium: 0,
  low: 0,
  other: 0,
});

const toSeverity = (value: string): Severity =>
  (SEVERITIES as string[]).includes(value) ? (value as Severity) : "other";

const toState = (value: string): VulnerabilityState =>
  value === "resolved"
    ? "resolved"
    : value === "dismissed"
      ? "dismissed"
      : "open";

/** A manifest GitLab did not name still needs a Package to sit under. */
export const UNKNOWN_MANIFEST = "(manifest not reported)";

export function groupByPackage(
  items: ReadVulnerability[]
): Pick<
  RepositoryVulnerabilities,
  "packages" | "open" | "resolved" | "dismissed"
> {
  const packages = new Map<string, PackageVulnerabilities>();
  const total = { open: noCounts(), resolved: 0, dismissed: 0 };

  for (const item of items) {
    const manifest = item.file ?? UNKNOWN_MANIFEST;
    let entry = packages.get(manifest);
    if (!entry) {
      entry = {
        manifest,
        open: noCounts(),
        resolved: 0,
        dismissed: 0,
        vulnerabilities: [],
      };
      packages.set(manifest, entry);
    }
    const vulnerability: Vulnerability = {
      id: item.id,
      title: item.title,
      severity: toSeverity(item.severity),
      state: toState(item.state),
      dependency: item.dependency,
      version: item.version,
      detectedAt: toIso(item.detectedAt),
      resolvedAt: toIso(item.resolvedAt),
      url: item.url,
    };
    entry.vulnerabilities.push(vulnerability);
    if (vulnerability.state === "open") {
      entry.open[vulnerability.severity] += 1;
      total.open[vulnerability.severity] += 1;
    } else {
      entry[vulnerability.state] += 1;
      total[vulnerability.state] += 1;
    }
  }

  const rank = (v: Vulnerability) =>
    (v.state === "open" ? 0 : 10) + SEVERITIES.indexOf(v.severity);
  for (const entry of packages.values()) {
    entry.vulnerabilities.sort((a, b) => rank(a) - rank(b));
  }
  return {
    packages: [...packages.values()].sort((a, b) =>
      a.manifest.localeCompare(b.manifest)
    ),
    ...total,
  };
}

/** GitLab's dependency-scanning findings per Repository, grouped by Package. */
@Injectable()
export class VulnerabilitiesCollector implements Collector<VulnerabilitiesSnapshot> {
  constructor(private readonly gitlab: GitlabClient) {}

  async collect(
    workspace: Workspace
  ): Promise<Collected<VulnerabilitiesSnapshot>> {
    const log = new ProblemLog();
    const repositories: VulnerabilitiesSnapshot["repositories"] = {};

    await mapLimit(
      repositoriesRead(workspace, "vulnerabilities"),
      PARALLEL,
      async ({ repository }) => {
        const reading = await log.attempt(
          "gitlab",
          `Vulnerabilities of ${repository.gitlabPath}`,
          () =>
            readVulnerabilities(this.gitlab, {
              fullPath: repository.gitlabPath,
              projectRef: gitlabRef(repository),
            })
        );
        repositories[repository.id] = reading.ok
          ? {
              source: reading.value.source,
              ...groupByPackage(reading.value.items),
              truncated: reading.value.truncated,
              problem: null,
            }
          : {
              source: null,
              packages: [],
              open: noCounts(),
              resolved: 0,
              dismissed: 0,
              truncated: false,
              problem: reading.message,
            };
      }
    );

    return {
      data: { repositories },
      problems: log.problems,
      outage: log.outage,
    };
  }
}
