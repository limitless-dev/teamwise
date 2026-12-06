import { Injectable } from "@nestjs/common";

import type { CommitRef, Gap, GapSide } from "@teamwise/contracts";

import {
  GitlabClient,
  type GitlabProjectRef,
} from "../integrations/gitlab/gitlab.client";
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
import {
  readSquashedMerges,
  withoutSquashed,
  type SquashedMerge,
} from "./squashed-merges";
import { gitlabRef, repositoriesRead, type Workspace } from "./workspace";

/** How many commits of one side of a Gap are kept for display. */
const KEEP_COMMITS = 40;

const EMPTY_SIDE: GapSide = {
  count: 0,
  mergeCount: 0,
  squashedCount: 0,
  commits: [],
  oldestAt: null,
  issueKeys: [],
};

export function toGapSide(
  commits: GitlabCommit[],
  findKeys: IssueKeyFinder,
  /** Commits already left out because a squashed merge took them across. */
  squashedCount = 0
): GapSide {
  const all = commits.map((commit) => toCommitRef(commit, findKeys));
  const changes = all.filter((commit) => !commit.isMerge);
  const newestFirst = (a: CommitRef, b: CommitRef) =>
    (b.at ?? "").localeCompare(a.at ?? "");
  const times = changes.map((commit) => commit.at).filter((at) => at !== null);
  return {
    count: changes.length,
    mergeCount: all.length - changes.length,
    squashedCount,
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
      repositoriesRead(workspace, "environments").filter(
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
        // Asked once for each pair of branches, whichever path asks first.
        const squashedAsked = new Map<string, Promise<SquashedMerge[]>>();
        const squashed = (from: string, to: string) => {
          const key = `${from}\n${to}`;
          const asked =
            squashedAsked.get(key) ??
            log
              .attempt(
                "gitlab",
                `Merges of ${from} into ${to} of ${repository.gitlabPath}`,
                () => readSquashedMerges(this.gitlab, ref, from, to)
              )
              .then((merges) => (merges.ok ? merges.value : []));
          squashedAsked.set(key, asked);
          return asked;
        };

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
          // Squashed merges leave the two histories apart, so the commits
          // GitLab lists may be ones whose changes already crossed.
          const apart =
            (ahead.ok && ahead.value.data.commits.length > 0) ||
            (behind.ok && behind.value.data.commits.length > 0);
          const [up, down] = apart
            ? await Promise.all([
                squashed(source.branch, target.branch),
                squashed(target.branch, source.branch),
              ])
            : [[], []];
          const [waiting, onlyInTarget] = await Promise.all([
            ahead.ok
              ? this.side(
                  log,
                  ref,
                  ahead.value.data.commits,
                  source.branch,
                  { into: up, from: down },
                  findKeys
                )
              : null,
            behind.ok
              ? this.side(
                  log,
                  ref,
                  behind.value.data.commits,
                  target.branch,
                  { into: down, from: up },
                  findKeys
                )
              : null,
          ]);
          gaps.push({
            ...base,
            ahead: waiting,
            behind: onlyInTarget,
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

  /**
   * One side of a Gap: the commits GitLab found on `branch` and not on the
   * other, less those whose changes a squashed merge already took across.
   * `into` are the squashed merges of this branch into the other, `from`
   * those of the other into this one.
   */
  private async side(
    log: ProblemLog,
    ref: GitlabProjectRef,
    commits: GitlabCommit[],
    branch: string,
    squashed: { into: SquashedMerge[]; from: SquashedMerge[] },
    findKeys: IssueKeyFinder
  ): Promise<GapSide> {
    const last = squashed.into.find((merge) => merge.head !== null);
    // Where the branch stood at its last squashed merge is a commit of its
    // own history unless that was rewritten since; then GitLab no longer
    // knows it, and the comparison stands as it is.
    const since =
      last && commits.length > 0
        ? await log.attempt(
            "gitlab",
            `Commits of ${branch} since its last squashed merge`,
            () => this.gitlab.compare(ref, last.head!, branch),
            { quietNotFound: true }
          )
        : null;
    const left = withoutSquashed(commits, {
      sinceLastSquash: since?.ok ? since.value.data.commits : null,
      squashCommits: new Set(squashed.from.map((merge) => merge.squashCommit)),
    });
    return toGapSide(left.commits, findKeys, left.squashedCount);
  }
}
