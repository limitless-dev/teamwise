import { describe, expect, it } from "vitest";

import { MAX_CASES, readTestReport } from "./tests.collector";

const test = (name: string, status: string, time: number | null) => ({
  name,
  status,
  classname: "suite.group",
  file: "src/thing.spec.ts",
  execution_time: time,
});

describe("readTestReport", () => {
  it("counts an errored test as failed, and lists failures before the slowest passes", () => {
    const report = readTestReport({
      total_count: 5,
      success_count: 2,
      failed_count: 1,
      error_count: 1,
      skipped_count: 1,
      total_time: 12.3456,
      test_suites: [
        {
          name: "unit",
          total_count: 3,
          success_count: 2,
          failed_count: 1,
          skipped_count: 0,
          error_count: 0,
          total_time: 2.3,
          test_cases: [
            test("quick", "success", 0.1),
            test("slow", "success", 2),
            test("broken", "failed", 0.2),
          ],
        },
        {
          name: "e2e",
          total_count: 2,
          success_count: 0,
          failed_count: 0,
          skipped_count: 1,
          error_count: 1,
          total_time: 10.0456,
          test_cases: [
            test("crashed", "error", 10.0456),
            test("not run", "skipped", 0),
          ],
        },
      ],
    });

    expect(report.tally).toEqual({
      total: 5,
      passed: 2,
      failed: 2,
      skipped: 1,
    });
    expect(report.testSeconds).toBe(12.346);
    // The suite that took longest comes first.
    expect(report.suites.map((suite) => suite.name)).toEqual(["e2e", "unit"]);
    expect(report.cases.map((entry) => [entry.name, entry.status])).toEqual([
      ["crashed", "failed"],
      ["broken", "failed"],
      ["slow", "passed"],
      ["quick", "passed"],
      ["not run", "skipped"],
    ]);
  });

  it("reads a pipeline that uploads no JUnit file as having no report, not zero tests", () => {
    expect(readTestReport({ total_count: 0, test_suites: [] })).toEqual({
      tally: null,
      testSeconds: null,
      suites: [],
      cases: [],
    });
  });

  it("keeps every failure when the report is larger than the list", () => {
    const cases = Array.from({ length: MAX_CASES + 50 }, (_, index) =>
      test(`t${index}`, index >= MAX_CASES + 45 ? "failed" : "success", index)
    );
    const report = readTestReport({
      total_count: cases.length,
      success_count: MAX_CASES + 45,
      failed_count: 5,
      test_suites: [
        { name: "unit", total_count: cases.length, test_cases: cases },
      ],
    });

    expect(report.tally!.total).toBe(MAX_CASES + 50);
    expect(report.cases).toHaveLength(MAX_CASES);
    expect(
      report.cases.filter((entry) => entry.status === "failed")
    ).toHaveLength(5);
    // The quickest passing tests are the ones left out.
    expect(report.cases.some((entry) => entry.name === "t0")).toBe(false);
  });

  it("leaves a time unknown when the report gives none", () => {
    const report = readTestReport({
      total_count: 1,
      success_count: 1,
      test_suites: [
        {
          name: "unit",
          total_count: 1,
          test_cases: [test("untimed", "success", null)],
        },
      ],
    });

    expect(report.testSeconds).toBeNull();
    expect(report.suites[0]!.seconds).toBeNull();
    expect(report.cases[0]!.seconds).toBeNull();
  });
});
