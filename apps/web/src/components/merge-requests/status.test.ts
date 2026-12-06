import { describe, expect, it } from "vitest";

import type { MergeRequest } from "@teamwise/contracts";

import { byStatus, statusOf, titleOf } from "./status";

const NORA = { username: "nora.dev", name: "Nora Haddad" };
const OMAR = { username: "omar.dev", name: "Omar Rahman" };
const LINA = { username: "lina.qa", name: "Lina Park" };

function mergeRequest(over: Partial<MergeRequest> = {}): MergeRequest {
  return {
    id: 1,
    iid: 1,
    gitlabProjectId: 101,
    repositoryId: "r-1",
    repositoryName: "backend",
    projectId: "p-1",
    projectName: "Atlas Platform",
    reference: "atlas/backend!1",
    title: "ATLAS-1 Something",
    url: "https://gitlab.example.invalid/atlas/backend/-/merge_requests/1",
    state: "opened",
    author: OMAR,
    reviewers: [NORA],
    sourceBranch: "feature/ATLAS-1",
    targetBranch: "develop",
    draft: false,
    hasConflicts: false,
    headSha: null,
    pipeline: { status: "success", url: null },
    approvals: { approvedBy: [], left: 1 },
    comments: 0,
    createdAt: "2026-12-01T09:00:00Z",
    updatedAt: "2026-12-02T09:00:00Z",
    mergedAt: null,
    issueKeys: ["ATLAS-1"],
    environmentMerge: null,
    stale: false,
    ...over,
  };
}

describe("statusOf", () => {
  it("is with the reviewer who has not approved, by name", () => {
    expect(statusOf(mergeRequest())).toMatchObject({
      status: "in_review",
      detail: "Waiting on Nora Haddad.",
      mine: false,
    });
  });

  it("names two reviewers still awaited, and counts more than that", () => {
    const partly = mergeRequest({
      reviewers: [NORA, LINA, OMAR],
      approvals: { approvedBy: [NORA], left: 1 },
    });
    expect(statusOf(partly).detail).toBe(
      "Waiting on Lina Park and Omar Rahman."
    );
    expect(
      statusOf(mergeRequest({ reviewers: [NORA, LINA, OMAR] })).detail
    ).toBe("Waiting on 3 reviewers.");
  });

  it("says so when the reader is the one awaited", () => {
    // "Your turn" on the row already says it, so there is nothing to add.
    expect(statusOf(mergeRequest(), "nora.dev")).toMatchObject({
      detail: null,
      mine: true,
    });
    expect(
      statusOf(mergeRequest({ reviewers: [NORA, LINA] }), "nora.dev").detail
    ).toBe("Waiting on you and Lina Park.");
  });

  it("is approved once its rules ask for no more approvals", () => {
    const approved = mergeRequest({
      approvals: { approvedBy: [NORA], left: 0 },
    });
    expect(statusOf(approved)).toMatchObject({
      status: "approved",
      detail: null,
    });
  });

  it("stays in review while the rules ask for more than those asked gave", () => {
    const short = mergeRequest({ approvals: { approvedBy: [NORA], left: 1 } });
    expect(statusOf(short)).toMatchObject({
      status: "in_review",
      detail: "Everyone asked has approved. It still needs 1 more approval.",
    });
  });

  it("has no reviewer when nobody was asked", () => {
    expect(statusOf(mergeRequest({ reviewers: [] }))).toMatchObject({
      status: "no_reviewer",
      detail: null,
    });
  });

  it("goes back to the author on conflicts or a failed pipeline, before any review", () => {
    expect(
      statusOf(
        mergeRequest({
          hasConflicts: true,
          approvals: { approvedBy: [NORA], left: 0 },
        })
      )
    ).toMatchObject({ status: "conflicts", detail: null, mine: false });
    expect(
      statusOf(mergeRequest({ pipeline: { status: "failed", url: null } }))
    ).toMatchObject({ status: "pipeline_failed", detail: null });
    expect(
      statusOf(mergeRequest({ hasConflicts: true }), "omar.dev")
    ).toMatchObject({ status: "conflicts", mine: true });
  });

  it("leaves a draft with its author whatever else is true of it", () => {
    expect(
      statusOf(mergeRequest({ draft: true, hasConflicts: true, reviewers: [] }))
    ).toMatchObject({
      status: "draft",
      detail: "It also conflicts with develop.",
    });
  });

  it("reads as in review when the approvals could not be read", () => {
    expect(statusOf(mergeRequest({ approvals: null, pipeline: null }))).toEqual(
      {
        status: "in_review",
        detail: "Waiting on Nora Haddad.",
        mine: false,
      }
    );
  });
});

describe("byStatus", () => {
  it("puts the held up first, then the reader's own, then the longest quiet", () => {
    const list = [
      mergeRequest({ iid: 1, draft: true }),
      mergeRequest({ iid: 2, updatedAt: "2026-12-02T09:00:00Z" }),
      mergeRequest({ iid: 3, updatedAt: "2026-11-20T09:00:00Z" }),
      mergeRequest({ iid: 4, reviewers: [LINA] }),
      mergeRequest({ iid: 5, hasConflicts: true }),
      mergeRequest({ iid: 6, reviewers: [] }),
    ];
    expect(list.sort(byStatus("lina.qa")).map(({ iid }) => iid)).toEqual([
      5, 6, 4, 3, 2, 1,
    ]);
  });
});

describe("titleOf", () => {
  it("drops GitLab's draft prefix from a draft only", () => {
    expect(
      titleOf(mergeRequest({ draft: true, title: "Draft: ATLAS-1 Something" }))
    ).toBe("ATLAS-1 Something");
    expect(
      titleOf(mergeRequest({ draft: true, title: "[WIP] ATLAS-1 Something" }))
    ).toBe("ATLAS-1 Something");
    expect(titleOf(mergeRequest({ title: "Draft the release notes" }))).toBe(
      "Draft the release notes"
    );
    expect(titleOf(mergeRequest({ draft: true, title: "Draft:" }))).toBe(
      "Draft:"
    );
  });
});
