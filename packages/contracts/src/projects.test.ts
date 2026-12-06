import { describe, expect, it } from "vitest";

import {
  categoryInputSchema,
  jiraSourceInputSchema,
  repositoryFlowInputSchema,
  repositoryInputSchema,
  repositoryUpdateSchema,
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

describe("repositoryUpdateSchema", () => {
  const form = {
    title: "",
    categoryIds: [],
    coverageBranch: "develop",
    excluded: [],
  };

  it("takes an emptied Title as no Title, and trims one that is given", () => {
    expect(repositoryUpdateSchema.parse(form).title).toBeNull();
    expect(
      repositoryUpdateSchema.parse({ ...form, title: "  Atlas API " }).title
    ).toBe("Atlas API");
  });

  it("keeps what a Repository is Excluded from once each, in teamwise's own order", () => {
    const parsed = repositoryUpdateSchema.parse({
      ...form,
      excluded: ["vulnerabilities", "tests", "vulnerabilities"],
    });

    expect(parsed.excluded).toEqual(["tests", "vulnerabilities"]);
  });

  it("rejects something a Repository cannot be Excluded from", () => {
    const result = repositoryUpdateSchema.safeParse({
      ...form,
      excluded: ["sprints"],
    });

    expect(result.success).toBe(false);
  });
});

describe("categoryInputSchema", () => {
  it("needs a name, and starts a Category with nothing Excluded", () => {
    expect(categoryInputSchema.parse({ name: " Frontend " })).toEqual({
      name: "Frontend",
      startsWithout: [],
    });
    expect(messages(categoryInputSchema.safeParse({ name: "  " }))).toEqual([
      "name: Enter a name",
    ]);
  });
});
