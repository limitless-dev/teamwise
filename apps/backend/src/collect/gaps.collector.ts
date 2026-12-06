import { Injectable } from "@nestjs/common";

import type { CommitRef, Gap, GapSide } from "@teamwise/contracts";

import { GitlabClient } from "../integrations/gitlab/gitlab.client";
import type { GitlabCommit } from "../integrations/gitlab/gitlab.schemas";
import { PARALLEL, type Collected, type Collector } from "./collector";
import {
  mapLimit,
  ProblemLog,
  toCommitRef,
  type IssueKeyFinder,
} from "./helpers";
import { IssueLookupService } from "./issue-lookup.service";
import { KnownIssueKeys } from "./known-issue-keys";
import type { GapsSnapshot } from "./snapshots";
import { allRepositories, gitlabRef, type Workspace } from "./workspace";

/** How many commits of one side of a Gap are kept for display. */
const KEEP_COMMITS = 40;

const EMPTY_SIDE: GapSide = {
  count: 0,
  mergeCount: 0,
  commits: [],
  oldestAt: null,
  issueKeys: [],
};

export function toGapSide(
  commits: GitlabCommit[],
  findKeys: IssueKeyFinder
): GapSide {
  const all = commits.map((commit) => toCommitRef(commit, findKeys));
  const changes = all.filter((commit) => !commit.isMerge);
  const newestFirst = (a: CommitRef, b: CommitRef) =>
    (b.at ?? "").localeCompare(a.at ?? "");
  const times = changes.map((commit) => commit.at).filter((at) => at !== null);
  return {
    count: changes.length,
    mergeCount: all.length - changes.length,
    commits: [...changes].sort(newestFirst).slice(0, KEEP_COMMITS),
    oldestAt: times.length > 0 ? times.sort()[0]! : null,
    issueKeys: [...new Set(changes.flatMap((commit) => commit.issueKeys))],
  };
}

/**
 * Where every Environment branch points, and the Gap along every Deployment
 * Path in both directions.
 */
@Injectable()
export class GapsCollector implements Collector<GapsSnapshot> {
  constructor(
    private readonly gitlab: GitlabClient,
    private readonly issues: IssueLookupService,
    private readonly knownKeys: KnownIssueKeys
  ) {}

  async collect(workspace: Workspace): Promise<Collected<GapsSnapshot>> {
    const log = new ProblemLog();
    const findKeys = await this.knownKeys.finder(workspace);
    const repositories: GapsSnapshot["repositories"] = {};

    await mapLimit(
      allRepositories(workspace).filter(
        ({ repository }) => repository.environments.length > 0
      ),
      PARALLEL,
      async ({ repository }) => {
        const ref = gitlabRef(repository);
        const heads: GapsSnapshot["repositories"][string]["heads"] = {};

        for (const environment of repository.environments) {
          const branch = await log.attempt(
            "gitlab",
            `Branch ${environment.branch} of ${repository.gitlabPath}`,
            () => this.gitlab.getBranch(ref, environment.branch),
            { quietNotFound: true }
          );
          heads[environment.id] = branch.ok
            ? {
                branchExists: true,
                head: branch.value.data.commit
                  ? toCommitRef(branch.value.data.commit, findKeys)
                  : null,
              }
            : // Only a clear "no such branch" says it is missing; any other
              // failure leaves the question open.
              { branchExists: !branch.notFound, head: null };
        }

        const environmentById = new Map(
          repository.environments.map((env) => [env.id, env])
        );
        const gaps: Gap[] = [];
        for (const path of repository.deploymentPaths) {
          const source = environmentById.get(path.sourceEnvironmentId);
          const target = environmentById.get(path.targetEnvironmentId);
          if (!source || !target) continue;
          const base = {
            deploymentPathId: path.id,
            sourceEnvironmentId: source.id,
            targetEnvironmentId: target.id,
          };
          const sourceHead = heads[source.id];
          const targetHead = heads[target.id];
          const missing = [
            [source, sourceHead],
            [target, targetHead],
          ]
            .filter(
              ([, head]) => head && !(head as typeof sourceHead)!.branchExists
            )
            .map(([env]) => (env as typeof source).branch);
          if (missing.length > 0) {
            gaps.push({
              ...base,
              ahead: null,
              behind: null,
              problem: `GitLab has no branch named ${missing.join(" or ")}.`,
            });
            continue;
          }
          // The same commit on both sides: nothing separates them.
          if (
            sourceHead?.head &&
            targetHead?.head &&
            sourceHead.head.sha === targetHead.head.sha
          ) {
            gaps.push({
              ...base,
              ahead: EMPTY_SIDE,
              behind: EMPTY_SIDE,
              problem: null,
            });
            continue;
          }
          const subject = `Gap ${source.name} to ${target.name} of ${repository.gitlabPath}`;
          const [ahead, behind] = await Promise.all([
            log.attempt("gitlab", subject, () =>
              this.gitlab.compare(ref, target.branch, source.branch)
            ),
            log.attempt("gitlab", subject, () =>
              this.gitlab.compare(ref, source.branch, target.branch)
            ),
          ]);
          gaps.push({
            ...base,
            ahead: ahead.ok
              ? toGapSide(ahead.value.data.commits, findKeys)
              : null,
            behind: behind.ok
              ? toGapSide(behind.value.data.commits, findKeys)
              : null,
            problem: !ahead.ok
              ? ahead.message
              : !behind.ok
                ? behind.message
                : null,
          });
        }
        repositories[repository.id] = { heads, gaps };
      }
    );

    const keys = Object.values(repositories).flatMap((repository) =>
      repository.gaps.flatMap((gap) => [
        ...(gap.ahead?.issueKeys ?? []),
        ...(gap.behind?.issueKeys ?? []),
      ])
    );
    return {
      data: { repositories, issues: await this.issues.lookup(keys) },
      problems: log.problems,
      outage: log.outage,
    };
  }
}
