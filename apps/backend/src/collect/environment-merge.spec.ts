import { describe, expect, it } from "vitest";

import { environmentMerge } from "./environment-merge";

/** The flow most Repositories follow, plus whatever paths a test adds. */
function flow(...extra: Array<[string, string]>) {
  const names = ["develop", "test", "poc", "stage", "master", "preprod"];
  const paths: Array<[string, string]> = [
    ["develop", "test"],
    ["test", "poc"],
    ["test", "stage"],
    ["stage", "master"],
    ["master", "preprod"],
    ...extra,
  ];
  return {
    environments: names.map((name) => ({
      id: `env-${name}`,
      name,
      branch: name,
      isProduction: name === "master",
    })),
    deploymentPaths: paths.map(([source, target]) => ({
      id: `path-${source}-${target}`,
      sourceEnvironmentId: `env-${source}`,
      targetEnvironmentId: `env-${target}`,
    })),
  };
}

describe("environmentMerge", () => {
  it("calls a merge along a Deployment Path a Deployment", () => {
    expect(environmentMerge(flow(), "develop", "test")).toBe("deployment");
    expect(environmentMerge(flow(), "stage", "master")).toBe("deployment");
  });

  it("calls a merge against a Deployment Path a Merge down", () => {
    expect(environmentMerge(flow(), "test", "develop")).toBe("merge_down");
  });

  it("follows the paths across the Environments in between", () => {
    // A hotfix on production brought all the way back, and a skipped step.
    expect(environmentMerge(flow(), "master", "develop")).toBe("merge_down");
    expect(environmentMerge(flow(), "develop", "stage")).toBe("deployment");
  });

  it("says nothing of two Environments no path leads between", () => {
    expect(environmentMerge(flow(), "poc", "stage")).toBeNull();
    expect(environmentMerge(flow(), "stage", "poc")).toBeNull();
  });

  it("says nothing of ordinary work", () => {
    expect(environmentMerge(flow(), "feature/ATL-1", "develop")).toBeNull();
    expect(environmentMerge(flow(), "develop", "feature/ATL-1")).toBeNull();
    expect(environmentMerge(flow(), "develop", "develop")).toBeNull();
  });

  it("lets a path drawn each way make a Deployment of both", () => {
    const hotfixes = flow(["preprod", "master"]);
    expect(environmentMerge(hotfixes, "master", "preprod")).toBe("deployment");
    expect(environmentMerge(hotfixes, "preprod", "master")).toBe("deployment");
  });
});
