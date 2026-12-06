import { describe, expect, it } from "vitest";

import type { TestsView } from "@teamwise/contracts";

import { formatTime, summarise } from "./test-helpers";

describe("formatTime", () => {
  it("writes a length of time at the precision worth reading", () => {
    expect(formatTime(0)).toBe("0 ms");
    expect(formatTime(0.084)).toBe("84 ms");
    expect(formatTime(12.44)).toBe("12.4 s");
    expect(formatTime(60)).toBe("1 min");
    expect(formatTime(200.4)).toBe("3 min 20 s");
    expect(formatTime(3900)).toBe("1 h 5 min");
  });
});

describe("summarise", () => {
  const repository = (
    name: string,
    tally: { total: number; failed: number } | null,
    testSeconds: number | null,
    coverage: number | null
  ): TestsView["projects"][number]["repositories"][number] => ({
    repositoryId: "00000000-0000-4000-8000-000000000001",
    name,
    titled: false,
    gitlabPath: `group/${name}`,
    webUrl: null,
    coverage: {
      branch: "develop",
      latest: coverage,
      latestAt: null,
      change: null,
      points: [],
      problem: null,
    },
    tests: {
      branch: "develop",
      pipeline: null,
      tally: tally && {
        total: tally.total,
        failed: tally.failed,
        passed: tally.total - tally.failed,
        skipped: 0,
      },
      testSeconds,
      suites: [],
      cases: [],
      history: [],
      problem: null,
    },
  });

  it("adds up the Repositories that publish a test report and names the outliers", () => {
    const summary = summarise({
      projects: [
        {
          projectId: "00000000-0000-4000-8000-0000000000aa",
          projectName: "Atlas",
          repositories: [
            repository("backend", { total: 500, failed: 0 }, 220, 84.2),
            repository("web", { total: 270, failed: 2 }, 570, 71.9),
            // Publishes no test report: counted as a Repository, not as zero tests.
            repository("mobile", null, null, null),
          ],
        },
      ],
      excluded: [],
      freshness: [],
    });

    expect(summary).toMatchObject({
      repositories: 3,
      reporting: 2,
      tests: 770,
      failed: 2,
      failing: ["web"],
      testSeconds: 790,
      longest: { name: "web", value: 570 },
      lowest: { name: "web", value: 71.9 },
    });
  });
});
