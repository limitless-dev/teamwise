import { Injectable } from "@nestjs/common";

import type {
  Coverage,
  PipelineReading,
  RepositoryTests,
  TestCase,
  TestStatus,
  TestSuite,
  TestTally,
} from "@teamwise/contracts";

import {
  GitlabClient,
  type GitlabProjectRef,
} from "../integrations/gitlab/gitlab.client";
import type {
  GitlabPipeline,
  GitlabTestReport,
} from "../integrations/gitlab/gitlab.schemas";
import { PrismaService } from "../shared/prisma/prisma.service";
import { PARALLEL, type Collected, type Collector } from "./collector";
import { mapLimit, ProblemLog, toIso } from "./helpers";
import type { TestsSnapshot } from "./snapshots";
import { gitlabRef, repositoriesRead, type Workspace } from "./workspace";

/** How many recent pipelines of the branch are looked at. */
const RECENT_PIPELINES = 10;
/** How many pipelines a trend shows. */
const TREND_POINTS = 30;
/** How many tests of one Repository are kept for the list. */
export const MAX_CASES = 500;
/** A pipeline in one of these states has said all it will say. */
const FINISHED = new Set(["success", "failed"]);
/** Set by the migration on rows whose tests and duration were never read. */
const CARRIED = "carried";

const round = (seconds: number) => Math.round(seconds * 1000) / 1000;

const toStatus = (status: string): TestStatus =>
  status === "success" ? "passed" : status === "skipped" ? "skipped" : "failed";

const tallyOf = (counts: {
  total_count?: number | null;
  success_count?: number | null;
  failed_count?: number | null;
  skipped_count?: number | null;
  error_count?: number | null;
}): TestTally => ({
  total: counts.total_count ?? 0,
  passed: counts.success_count ?? 0,
  // A test that errored did not pass; the lead reads both as "failed".
  failed: (counts.failed_count ?? 0) + (counts.error_count ?? 0),
  skipped: counts.skipped_count ?? 0,
});

/**
 * Turns a pipeline's full test report into what the screen shows: the
 * tally, the suites, and the tests worth listing (failed ones, then the
 * slowest), capped so a suite of thousands does not swamp the store.
 */
export function readTestReport(
  report: GitlabTestReport
): Pick<RepositoryTests, "tally" | "testSeconds" | "suites" | "cases"> {
  const tally = tallyOf(report);
  if (tally.total === 0) {
    return { tally: null, testSeconds: null, suites: [], cases: [] };
  }
  const suites: TestSuite[] = (report.test_suites ?? []).map((suite) => ({
    name: suite.name,
    tally: tallyOf(suite),
    seconds:
      suite.total_time === null || suite.total_time === undefined
        ? null
        : round(suite.total_time),
  }));
  const rank: Record<TestStatus, number> = { failed: 0, passed: 1, skipped: 2 };
  const cases: TestCase[] = (report.test_suites ?? [])
    .flatMap((suite) =>
      (suite.test_cases ?? []).map((test): TestCase => ({
        suite: suite.name,
        name: test.name,
        group: test.classname ?? null,
        file: test.file ?? null,
        status: toStatus(test.status),
        seconds:
          test.execution_time === null || test.execution_time === undefined
            ? null
            : round(test.execution_time),
      }))
    )
    .sort(
      (a, b) =>
        rank[a.status] - rank[b.status] || (b.seconds ?? 0) - (a.seconds ?? 0)
    )
    .slice(0, MAX_CASES);
  return {
    tally,
    testSeconds:
      report.total_time === null || report.total_time === undefined
        ? null
        : round(report.total_time),
    suites: suites.sort((a, b) => (b.seconds ?? 0) - (a.seconds ?? 0)),
    cases,
  };
}

type Detail = Pick<
  RepositoryTests,
  "tally" | "testSeconds" | "suites" | "cases"
>;

/**
 * Tests and coverage per Repository, from the pipelines of its coverage
 * branch. Each finished pipeline is read once and its figures kept, so the
 * trends grow from those kept readings; the full list of tests is read for
 * the newest finished pipeline only.
 */
@Injectable()
export class TestsCollector implements Collector<TestsSnapshot> {
  /** The newest pipeline's full report, reused until a newer one finishes. */
  private readonly details = new Map<
    string,
    { pipelineId: number; detail: Detail }
  >();

  constructor(
    private readonly gitlab: GitlabClient,
    private readonly prisma: PrismaService
  ) {}

  async collect(workspace: Workspace): Promise<Collected<TestsSnapshot>> {
    const log = new ProblemLog();
    const repositories: TestsSnapshot["repositories"] = {};

    await mapLimit(
      repositoriesRead(workspace, "tests"),
      PARALLEL,
      async ({ repository }) => {
        const ref = gitlabRef(repository);
        const branch = repository.coverageBranch;
        let problem: string | null = null;
        let newest: GitlabPipeline | null = null;

        const pipelines = await log.attempt(
          "gitlab",
          `Pipelines of ${repository.gitlabPath} on ${branch}`,
          () =>
            this.gitlab.listPipelines(ref, {
              ref: branch,
              perPage: RECENT_PIPELINES,
            })
        );
        if (pipelines.ok) {
          const finished = pipelines.value.data.filter((pipeline) =>
            FINISHED.has(pipeline.status)
          );
          newest = finished[0] ?? null;
          await this.keepReadings(log, repository, ref, branch, finished);
        } else {
          problem = pipelines.message;
        }

        const stored = (
          await this.prisma.pipelineRun.findMany({
            where: { repositoryId: repository.id, branch },
            orderBy: { measuredAt: "desc" },
            take: TREND_POINTS,
          })
        ).reverse();

        const withCoverage = stored.filter((run) => run.coverage !== null);
        const latest = withCoverage.at(-1) ?? null;
        const before = withCoverage.at(-2) ?? null;
        const coverage: Coverage = {
          branch,
          latest: latest?.coverage ?? null,
          latestAt: latest?.measuredAt.toISOString() ?? null,
          change:
            latest && before
              ? Math.round((latest.coverage! - before.coverage!) * 100) / 100
              : null,
          points: withCoverage.map((run) => ({
            at: run.measuredAt.toISOString(),
            value: run.coverage!,
          })),
          problem,
        };

        const history: PipelineReading[] = stored
          .filter((run) => run.status !== CARRIED)
          .map((run) => ({
            pipelineId: run.pipelineId,
            at: run.measuredAt.toISOString(),
            status: run.status,
            tests: run.testTotal,
            failed: run.testFailed,
            testSeconds: run.testSeconds,
            pipelineSeconds: run.pipelineSeconds,
            coverage: run.coverage,
          }));

        const detail = newest
          ? await this.detailOf(log, repository, ref, newest)
          : null;
        const newestRun = newest
          ? stored.find((run) => run.pipelineId === newest.id)
          : undefined;
        const tests: RepositoryTests = {
          branch,
          pipeline: newest
            ? {
                id: newest.id,
                status: newest.status,
                url: newest.web_url ?? null,
                at: toIso(newest.updated_at ?? newest.created_at),
                seconds: newestRun?.pipelineSeconds ?? null,
              }
            : null,
          tally: detail?.tally ?? null,
          testSeconds: detail?.testSeconds ?? null,
          suites: detail?.suites ?? [],
          cases: detail?.cases ?? [],
          history,
          problem,
        };

        repositories[repository.id] = { coverage, tests };
      }
    );

    return {
      data: { repositories },
      problems: log.problems,
      outage: log.outage,
    };
  }

  /** Reads and stores the figures of each finished pipeline not yet read. */
  private async keepReadings(
    log: ProblemLog,
    repository: { id: string; gitlabPath: string },
    ref: GitlabProjectRef,
    branch: string,
    finished: GitlabPipeline[]
  ) {
    const read = new Set(
      (
        await this.prisma.pipelineRun.findMany({
          where: {
            repositoryId: repository.id,
            pipelineId: { in: finished.map((pipeline) => pipeline.id) },
            status: { not: CARRIED },
          },
          select: { pipelineId: true },
        })
      ).map((run) => run.pipelineId)
    );
    for (const pipeline of finished) {
      if (read.has(pipeline.id)) continue;
      const subject = `Pipeline ${pipeline.id} of ${repository.gitlabPath}`;
      // Coverage and duration are only on the single-pipeline response.
      const full = await log.attempt("gitlab", subject, () =>
        this.gitlab.getPipeline(ref, pipeline.id)
      );
      if (!full.ok) continue;
      const summary = await log.attempt(
        "gitlab",
        `Test report of ${subject.toLowerCase()}`,
        () => this.gitlab.getPipelineTestReportSummary(ref, pipeline.id),
        // An older GitLab has no such endpoint: tests are simply not shown.
        { quietNotFound: true }
      );
      const total = summary.ok ? summary.value.data.total : null;
      const hasTests = (total?.count ?? 0) > 0;
      const coverage = Number.parseFloat(full.value.data.coverage ?? "");
      const fields = {
        branch,
        status: pipeline.status,
        measuredAt:
          toIso(full.value.data.updated_at ?? full.value.data.created_at) ??
          new Date().toISOString(),
        coverage: Number.isFinite(coverage) ? coverage : null,
        testTotal: hasTests ? (total!.count ?? 0) : null,
        testFailed: hasTests
          ? (total!.failed ?? 0) + (total!.error ?? 0)
          : null,
        testSkipped: hasTests ? (total!.skipped ?? 0) : null,
        testSeconds:
          hasTests && total!.time != null ? round(total!.time) : null,
        pipelineSeconds: full.value.data.duration ?? null,
      };
      await this.prisma.pipelineRun.upsert({
        where: {
          repositoryId_pipelineId: {
            repositoryId: repository.id,
            pipelineId: pipeline.id,
          },
        },
        create: {
          repositoryId: repository.id,
          pipelineId: pipeline.id,
          ...fields,
        },
        update: fields,
      });
    }
  }

  private async detailOf(
    log: ProblemLog,
    repository: { id: string; gitlabPath: string },
    ref: GitlabProjectRef,
    newest: GitlabPipeline
  ): Promise<Detail | null> {
    const cached = this.details.get(repository.id);
    if (cached?.pipelineId === newest.id) return cached.detail;
    const report = await log.attempt(
      "gitlab",
      `Tests of pipeline ${newest.id} of ${repository.gitlabPath}`,
      () => this.gitlab.getPipelineTestReport(ref, newest.id),
      { quietNotFound: true }
    );
    if (!report.ok) return null;
    const detail = readTestReport(report.value.data);
    this.details.set(repository.id, { pipelineId: newest.id, detail });
    return detail;
  }
}
