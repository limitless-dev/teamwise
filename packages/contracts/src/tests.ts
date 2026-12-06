import { z } from "zod";

import { idSchema, timestampSchema } from "./common";
import { excludedRepositorySchema } from "./projects";
import { freshnessSchema } from "./refresh";

export const coverageSchema = z.object({
  branch: z.string(),
  /** Percentage from the newest pipeline that reported one. */
  latest: z.number().nullable(),
  latestAt: timestampSchema.nullable(),
  /** Change against the reading before it, in percentage points. */
  change: z.number().nullable(),
  /** Oldest first. */
  points: z.array(z.object({ at: timestampSchema, value: z.number() })),
  problem: z.string().nullable(),
});
export type Coverage = z.infer<typeof coverageSchema>;

/** How many tests there were and how they ended. An errored test counts as failed. */
export const testTallySchema = z.object({
  total: z.number().int(),
  passed: z.number().int(),
  failed: z.number().int(),
  skipped: z.number().int(),
});
export type TestTally = z.infer<typeof testTallySchema>;

/** One group of tests as the pipeline reported it, usually one CI job. */
export const testSuiteSchema = z.object({
  name: z.string(),
  tally: testTallySchema,
  /** Seconds, summed over the suite's tests. */
  seconds: z.number().nullable(),
});
export type TestSuite = z.infer<typeof testSuiteSchema>;

export const testStatusSchema = z.enum(["passed", "failed", "skipped"]);
export type TestStatus = z.infer<typeof testStatusSchema>;

export const testCaseSchema = z.object({
  suite: z.string(),
  name: z.string(),
  /** The class or group the test report files it under. */
  group: z.string().nullable(),
  file: z.string().nullable(),
  status: testStatusSchema,
  /** Seconds the test took, as its report says. */
  seconds: z.number().nullable(),
});
export type TestCase = z.infer<typeof testCaseSchema>;

/** What one finished pipeline came to, for the trends. */
export const pipelineReadingSchema = z.object({
  pipelineId: z.number().int(),
  at: timestampSchema,
  /** GitLab's own status: "success" or "failed". */
  status: z.string(),
  /** Null: the pipeline published no test report. */
  tests: z.number().int().nullable(),
  failed: z.number().int().nullable(),
  /** Seconds, summed over the tests. */
  testSeconds: z.number().nullable(),
  /** Seconds the whole pipeline ran for. */
  pipelineSeconds: z.number().nullable(),
  coverage: z.number().nullable(),
});
export type PipelineReading = z.infer<typeof pipelineReadingSchema>;

/** The tests of one Repository, from the newest finished pipeline on its coverage branch. */
export const repositoryTestsSchema = z.object({
  branch: z.string(),
  /** The pipeline the figures come from. Null: none has finished on the branch. */
  pipeline: z
    .object({
      id: z.number().int(),
      status: z.string(),
      url: z.string().nullable(),
      at: timestampSchema.nullable(),
      /** Seconds the whole pipeline ran for: tests, builds and waiting. */
      seconds: z.number().nullable(),
    })
    .nullable(),
  /** Null: the pipeline published no test report. */
  tally: testTallySchema.nullable(),
  /** Seconds, summed over every test. Tests run side by side take less on the clock. */
  testSeconds: z.number().nullable(),
  suites: z.array(testSuiteSchema),
  /** Failed tests first, then the slowest. Capped; `tally.total` is the full number. */
  cases: z.array(testCaseSchema),
  /** Oldest first. */
  history: z.array(pipelineReadingSchema),
  problem: z.string().nullable(),
});
export type RepositoryTests = z.infer<typeof repositoryTestsSchema>;

export const testsViewSchema = z.object({
  projects: z.array(
    z.object({
      projectId: idSchema,
      projectName: z.string(),
      repositories: z.array(
        z.object({
          repositoryId: idSchema,
          /** Its Title, or GitLab's name when the lead gave it none. */
          name: z.string(),
          /** Whether `name` is a Title the lead gave. */
          titled: z.boolean(),
          gitlabPath: z.string(),
          webUrl: z.string().nullable(),
          /** Null: not collected yet. */
          coverage: coverageSchema.nullable(),
          tests: repositoryTestsSchema.nullable(),
        })
      ),
    })
  ),
  /** Repositories the lead Excluded from unit tests. */
  excluded: z.array(excludedRepositorySchema),
  freshness: z.array(freshnessSchema),
});
export type TestsView = z.infer<typeof testsViewSchema>;
