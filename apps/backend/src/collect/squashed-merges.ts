import type {
  GitlabClient,
  GitlabProjectRef,
} from "../integrations/gitlab/gitlab.client";
import type {
  GitlabCommit,
  GitlabMergeRequest,
} from "../integrations/gitlab/gitlab.schemas";

/**
 * A merge with "squash commits" puts one new commit on the target that holds
 * the source's changes, and none of the source's own commits. The two
 * histories never join, so comparing the branches goes on listing the
 * source's commits as missing from the target and the squash commit as
 * missing from the source, although nothing separates them.
 */
export type SquashedMerge = {
  /** Where the source branch was when it was merged. */
  head: string | null;
  /** The commit the merge put on the target. */
  squashCommit: string;
  mergedAt: string | null;
};

/** The squashed ones among merged Merge Requests, the latest merge first. */
export function squashedMerges(
  mergeRequests: GitlabMergeRequest[]
): SquashedMerge[] {
  return mergeRequests
    .flatMap((mr) =>
      mr.squash_commit_sha
        ? [
            {
              head: mr.sha ?? null,
              squashCommit: mr.squash_commit_sha,
              mergedAt: mr.merged_at ?? null,
            },
          ]
        : []
    )
    .sort((a, b) => (b.mergedAt ?? "").localeCompare(a.mergedAt ?? ""));
}

/** How many merged Merge Requests between two branches are looked through. */
const MERGES_READ = 100;

/** The squashed merges of one branch into another, the latest first. */
export async function readSquashedMerges(
  gitlab: GitlabClient,
  ref: GitlabProjectRef,
  sourceBranch: string,
  targetBranch: string
): Promise<SquashedMerge[]> {
  const merged = await gitlab.listProjectMergeRequests(ref, {
    state: "merged",
    sourceBranch,
    targetBranch,
    perPage: MERGES_READ,
  });
  return squashedMerges(merged.data);
}

const isMerge = (commit: GitlabCommit) => (commit.parent_ids?.length ?? 0) > 1;

/**
 * The commits one branch has that a comparison found missing from the other,
 * less the ones squashed merges account for:
 *
 * - `sinceLastSquash`: the branch's commits made after it was last squashed
 *   into the other. Anything older crossed in that merge. Null when it was
 *   never squashed into the other, or the commits since could not be read.
 * - `squashCommits`: the commits squashed merges from the other branch put
 *   on this one. Each holds changes the other branch already has.
 *
 * `squashedCount` is how many commits with a change of their own were left
 * out.
 */
export function withoutSquashed(
  commits: GitlabCommit[],
  known: {
    sinceLastSquash: GitlabCommit[] | null;
    squashCommits: ReadonlySet<string>;
  }
): { commits: GitlabCommit[]; squashedCount: number } {
  const since = known.sinceLastSquash
    ? new Set(known.sinceLastSquash.map((commit) => commit.id))
    : null;
  const kept = commits.filter(
    (commit) =>
      !known.squashCommits.has(commit.id) && (!since || since.has(commit.id))
  );
  const changes = (list: GitlabCommit[]) =>
    list.filter((commit) => !isMerge(commit)).length;
  return { commits: kept, squashedCount: changes(commits) - changes(kept) };
}
