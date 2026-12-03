import { Injectable } from "@nestjs/common";

import type { Coverage } from "@teamwise/contracts";

import { GitlabClient } from "../integrations/gitlab/gitlab.client";
import { PrismaService } from "../shared/prisma/prisma.service";
import { PARALLEL, type Collected, type Collector } from "./collector";
import { mapLimit, ProblemLog, toIso } from "./helpers";
import type { CoverageSnapshot } from "./snapshots";
import { allRepositories, gitlabRef, type Workspace } from "./workspace";

/** How many recent pipelines are looked at for coverage they reported. */
const RECENT_PIPELINES = 10;
/** How many readings a trend shows. */
const TREND_POINTS = 30;

/**
 * Coverage per Repository, from the pipelines of its coverage branch. GitLab
 * only gives the figure on a single pipeline, so each pipeline is read once
 * and its figure kept; the trend grows from those kept readings.
 */
@Injectable()
export class CoverageCollector implements Collector<CoverageSnapshot> {
  constructor(
    private readonly gitlab: GitlabClient,
    private readonly prisma: PrismaService
  ) {}

  async collect(workspace: Workspace): Promise<Collected<CoverageSnapshot>> {
    const log = new ProblemLog();
    const repositories: CoverageSnapshot["repositories"] = {};

    await mapLimit(
      allRepositories(workspace),
      PARALLEL,
      async ({ repository }) => {
        const ref = gitlabRef(repository);
        const branch = repository.coverageBranch;
        let problem: string | null = null;

        const pipelines = await log.attempt(
          "gitlab",
          `Pipelines of ${repository.gitlabPath} on ${branch}`,
          () =>
            this.gitlab.listPipelines(ref, {
              ref: branch,
              perPage: RECENT_PIPELINES,
            })
        );
        if (pipelines.ok) {
          const finished = pipelines.value.data.filter(
            (pipeline) => pipeline.status === "success"
          );
          const known = new Set(
            (
              await this.prisma.coveragePoint.findMany({
                where: {
                  repositoryId: repository.id,
                  pipelineId: { in: finished.map((pipeline) => pipeline.id) },
                },
                select: { pipelineId: true },
              })
            ).map((point) => point.pipelineId)
          );
          for (const pipeline of finished) {
            if (known.has(pipeline.id)) continue;
            const full = await log.attempt(
              "gitlab",
              `Pipeline ${pipeline.id} of ${repository.gitlabPath}`,
              () => this.gitlab.getPipeline(ref, pipeline.id)
            );
            if (!full.ok) continue;
            const value = Number.parseFloat(full.value.data.coverage ?? "");
            if (!Number.isFinite(value)) continue;
            const measuredAt =
              toIso(full.value.data.updated_at ?? full.value.data.created_at) ??
              new Date().toISOString();
            await this.prisma.coveragePoint.upsert({
              where: {
                repositoryId_pipelineId: {
                  repositoryId: repository.id,
                  pipelineId: pipeline.id,
                },
              },
              create: {
                repositoryId: repository.id,
                pipelineId: pipeline.id,
                branch,
                value,
                measuredAt,
              },
              update: { value, measuredAt, branch },
            });
          }
        } else {
          problem = pipelines.message;
        }

        const stored = await this.prisma.coveragePoint.findMany({
          where: { repositoryId: repository.id, branch },
          orderBy: { measuredAt: "desc" },
          take: TREND_POINTS,
        });
        const points = stored.reverse().map((point) => ({
          at: point.measuredAt.toISOString(),
          value: point.value,
        }));
        const latest = points.at(-1) ?? null;
        const before = points.at(-2) ?? null;
        const coverage: Coverage = {
          branch,
          latest: latest?.value ?? null,
          latestAt: latest?.at ?? null,
          change:
            latest && before
              ? Math.round((latest.value - before.value) * 100) / 100
              : null,
          points,
          problem,
        };
        repositories[repository.id] = coverage;
      }
    );

    return {
      data: { repositories },
      problems: log.problems,
      outage: log.outage,
    };
  }
}
