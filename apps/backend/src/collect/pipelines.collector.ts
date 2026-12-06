import { Injectable } from "@nestjs/common";

import type { PipelineState } from "@teamwise/contracts";

import { GitlabClient } from "../integrations/gitlab/gitlab.client";
import type { GitlabPipeline } from "../integrations/gitlab/gitlab.schemas";
import { PARALLEL, type Collected, type Collector } from "./collector";
import { mapLimit, ProblemLog, toIso } from "./helpers";
import type { PipelinesSnapshot } from "./snapshots";
import { gitlabRef, repositoriesRead, type Workspace } from "./workspace";

const toState = (pipeline: GitlabPipeline): PipelineState => ({
  id: pipeline.id,
  status: pipeline.status,
  url: pipeline.web_url ?? null,
  at: toIso(pipeline.updated_at ?? pipeline.created_at),
});

/** The latest pipeline result on every Environment branch. */
@Injectable()
export class PipelinesCollector implements Collector<PipelinesSnapshot> {
  constructor(private readonly gitlab: GitlabClient) {}

  async collect(workspace: Workspace): Promise<Collected<PipelinesSnapshot>> {
    const log = new ProblemLog();
    const byEnvironment: PipelinesSnapshot["byEnvironment"] = {};

    await mapLimit(
      repositoriesRead(workspace, "environments").filter(
        ({ repository }) => repository.environments.length > 0
      ),
      PARALLEL,
      async ({ repository }) => {
        const ref = gitlabRef(repository);
        // One request usually covers every branch: the newest pipelines of
        // the whole Repository, newest first.
        const recent = await log.attempt(
          "gitlab",
          `Pipelines of ${repository.gitlabPath}`,
          () => this.gitlab.listPipelines(ref, { perPage: 100 })
        );
        if (!recent.ok) return;
        const newest = new Map<string, GitlabPipeline>();
        for (const pipeline of recent.value.data) {
          if (pipeline.ref && !newest.has(pipeline.ref)) {
            newest.set(pipeline.ref, pipeline);
          }
        }
        const pageWasFull = recent.value.data.length >= 100;

        for (const environment of repository.environments) {
          let pipeline = newest.get(environment.branch) ?? null;
          // A quiet branch may have fallen off that first page.
          if (!pipeline && pageWasFull) {
            const own = await log.attempt(
              "gitlab",
              `Pipelines of ${repository.gitlabPath} on ${environment.branch}`,
              () =>
                this.gitlab.listPipelines(ref, {
                  ref: environment.branch,
                  perPage: 1,
                })
            );
            pipeline = own.ok ? (own.value.data[0] ?? null) : null;
          }
          byEnvironment[environment.id] = pipeline ? toState(pipeline) : null;
        }
      }
    );

    return {
      data: { byEnvironment },
      problems: log.problems,
      outage: log.outage,
    };
  }
}
