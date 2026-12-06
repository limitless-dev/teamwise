import { describe, expect, it } from "vitest";

import {
  jiraSourceInputSchema,
  repositoryFlowInputSchema,
  repositoryInputSchema,
  STANDARD_FLOW,
} from "./projects";

const messages = (result: {
  success: boolean;
  error?: { issues: Array<{ path: PropertyKey[]; message: string }> };
}) =>
  (result.error?.issues ?? []).map(
    (issue) => `${issue.path.join(".")}: ${issue.message}`
  );

describe("repositoryFlowInputSchema", () => {
  it("accepts the standard flow, with exactly one production Environment", () => {
    const result = repositoryFlowInputSchema.safeParse(STANDARD_FLOW);

    expect(result.success).toBe(true);
    expect(STANDARD_FLOW.environments.filter((e) => e.isProduction)).toEqual([
      expect.objectContaining({ name: "master" }),
    ]);
  });

  it("accepts a path and its reverse, for hotfixes that travel back", () => {
    const result = repositoryFlowInputSchema.safeParse({
      environments: [
        { name: "master", branch: "master" },
        { name: "preprod", branch: "preprod" },
      ],
      deploymentPaths: [
        { source: "master", target: "preprod" },
        { source: "preprod", target: "master" },
      ],
    });

    expect(result.success).toBe(true);
  });

  it("rejects two Environments sharing a name (ignoring case) or a branch", () => {
    const result = repositoryFlowInputSchema.safeParse({
      environments: [
        { name: "Stage", branch: "stage" },
        { name: "stage", branch: "staging" },
        { name: "uat", branch: "stage" },
      ],
      deploymentPaths: [],
    });

    expect(messages(result)).toEqual([
      "environments.1.name: Two Environments have this name",
      "environments.2.branch: Two Environments use this branch",
    ]);
  });

  it("rejects more than one production Environment", () => {
    const result = repositoryFlowInputSchema.safeParse({
      environments: [
        { name: "a", branch: "a", isProduction: true },
        { name: "b", branch: "b", isProduction: true },
      ],
      deploymentPaths: [],
    });

    expect(messages(result)).toEqual([
      "environments: Only one Environment can be production",
    ]);
  });

  it("rejects paths to unknown Environments, to themselves, and repeats", () => {
    const result = repositoryFlowInputSchema.safeParse({
      environments: [
        { name: "develop", branch: "develop" },
        { name: "test", branch: "test" },
      ],
      deploymentPaths: [
        { source: "develop", target: "nowhere" },
        { source: "test", target: "test" },
        { source: "develop", target: "test" },
        { source: "Develop", target: "TEST" },
      ],
    });

    expect(messages(result)).toEqual([
      "deploymentPaths.0.target: This is not one of the Environments above",
      "deploymentPaths.1.target: A path needs two different Environments",
      "deploymentPaths.3.target: This path is listed twice",
    ]);
  });
});

describe("jiraSourceInputSchema", () => {
  it("wants a number for a board and a key for a project", () => {
    expect(
      jiraSourceInputSchema.safeParse({ kind: "BOARD", externalId: "12" })
        .success
    ).toBe(true);
    expect(
      jiraSourceInputSchema.safeParse({ kind: "BOARD", externalId: "ATLAS" })
        .success
    ).toBe(false);
    expect(
      jiraSourceInputSchema.safeParse({ kind: "PROJECT", externalId: "ATLAS" })
        .success
    ).toBe(true);
    expect(
      jiraSourceInputSchema.safeParse({
        kind: "PROJECT",
        externalId: "ATLAS-142",
      }).success
    ).toBe(false);
  });

  it("does not save unverified unless asked", () => {
    const parsed = jiraSourceInputSchema.parse({
      kind: "PROJECT",
      externalId: " ATLAS ",
    });

    expect(parsed).toEqual({
      kind: "PROJECT",
      externalId: "ATLAS",
      allowUnverified: false,
    });
  });
});

describe("repositoryInputSchema", () => {
  it("wants a full path with a group", () => {
    expect(
      repositoryInputSchema.safeParse({ gitlabPath: "atlas/backend" }).success
    ).toBe(true);
    expect(
      repositoryInputSchema.safeParse({ gitlabPath: "group/sub/repo" }).success
    ).toBe(true);
    expect(
      repositoryInputSchema.safeParse({ gitlabPath: "backend" }).success
    ).toBe(false);
    expect(
      repositoryInputSchema.safeParse({ gitlabPath: "atlas/ backend" }).success
    ).toBe(false);
  });
});
