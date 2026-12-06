import { describe, expect, it } from "vitest";

import type {
  GitlabCommit,
  GitlabMergeRequest,
} from "../integrations/gitlab/gitlab.schemas";
import { squashedMerges, withoutSquashed } from "./squashed-merges";

const commit = (id: string, parents = 1): GitlabCommit => ({
  id,
  parent_ids: Array.from({ length: parents }, (_, index) => `${id}-p${index}`),
});

const merged = (
  iid: number,
  mergedAt: string,
  squash: string | null
): GitlabMergeRequest => ({
  id: iid,
  iid,
  project_id: 1,
  title: "Deploy develop to test",
  state: "merged",
  web_url: `https://gitlab.example.invalid/a/b/-/merge_requests/${iid}`,
  source_branch: "develop",
  target_branch: "test",
  sha: `head-${iid}`,
  squash_commit_sha: squash,
  created_at: mergedAt,
  updated_at: mergedAt,
  merged_at: mergedAt,
});

describe("squashedMerges", () => {
  it("keeps the squashed merges only, the latest first", () => {
    expect(
      squashedMerges([
        merged(1, "2026-11-01T10:00:00Z", "s1"),
        merged(3, "2026-11-20T10:00:00Z", null),
        merged(2, "2026-11-10T10:00:00Z", "s2"),
      ])
    ).toEqual([
      { head: "head-2", squashCommit: "s2", mergedAt: "2026-11-10T10:00:00Z" },
      { head: "head-1", squashCommit: "s1", mergedAt: "2026-11-01T10:00:00Z" },
    ]);
  });
});

describe("withoutSquashed", () => {
  it("leaves a comparison as it is where nothing was squashed", () => {
    const commits = [commit("a"), commit("b")];
    expect(
      withoutSquashed(commits, {
        sinceLastSquash: null,
        squashCommits: new Set(),
      })
    ).toEqual({ commits, squashedCount: 0 });
  });

  it("counts as waiting only what was made since the branch was last squashed in", () => {
    // develop was squashed into test at c; d came after.
    const left = withoutSquashed(
      [commit("a"), commit("b"), commit("c"), commit("d")],
      { sinceLastSquash: [commit("d")], squashCommits: new Set() }
    );
    expect(left.commits.map((c) => c.id)).toEqual(["d"]);
    expect(left.squashedCount).toBe(3);
  });

  it("finds nothing waiting right after a squashed merge", () => {
    const left = withoutSquashed([commit("a"), commit("b")], {
      sinceLastSquash: [],
      squashCommits: new Set(),
    });
    expect(left).toEqual({ commits: [], squashedCount: 2 });
  });

  it("does not take the commit a squashed merge made for a change of the target's own", () => {
    // test holds the squash commit and a hotfix made there.
    const left = withoutSquashed([commit("squash"), commit("hotfix")], {
      sinceLastSquash: null,
      squashCommits: new Set(["squash"]),
    });
    expect(left.commits.map((c) => c.id)).toEqual(["hotfix"]);
    expect(left.squashedCount).toBe(1);
  });

  it("leaves merge commits out of the count of what was squashed", () => {
    const left = withoutSquashed([commit("a"), commit("m", 2), commit("b")], {
      sinceLastSquash: [commit("b")],
      squashCommits: new Set(),
    });
    expect(left.commits.map((c) => c.id)).toEqual(["b"]);
    expect(left.squashedCount).toBe(1);
  });
});
