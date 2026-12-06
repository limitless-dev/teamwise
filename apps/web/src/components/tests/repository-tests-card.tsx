import type { ReactNode } from "react";
import { InfoIcon, TriangleAlertIcon } from "lucide-react";

import type { TestsView } from "@teamwise/contracts";
import {
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  MetricChange,
  StatusTag,
} from "@teamwise/ui";

import { formatDateTime, formatPercent, plural, timeAgo } from "@/lib/format";
import { ExternalLink, PipelineStatus } from "@/components/dashboard/markers";
import { CategoryBadges } from "@/components/repositories/category-badges";

import { OutcomeBar } from "./outcome-bar";
import { SuitesTable } from "./suites-table";
import { TestCasesTable } from "./test-cases-table";
import { formatCount, formatTime } from "./test-helpers";
import { TrendLine } from "./trend-line";

type RepositoryTests = TestsView["projects"][number]["repositories"][number];
type Point = { at: string; value: number };

/** One figure of a Repository with what explains it underneath. */
function Figure({
  label,
  value,
  children,
}: {
  label: string;
  /** Null: there is no figure, and the children say why. */
  value: ReactNode | null;
  children?: ReactNode;
}) {
  return (
    <section className="flex min-w-0 flex-col gap-2">
      <h4 className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
        {label}
      </h4>
      {value === null ? null : (
        <div className="text-heading text-3xl font-bold tabular-nums">
          {value}
        </div>
      )}
      {children}
    </section>
  );
}

const Caption = ({ children }: { children: ReactNode }) => (
  <p className="text-muted-foreground text-xs text-pretty">{children}</p>
);

/** How a figure moved against the previous pipeline. */
function Moved({
  points,
  format,
  tone = "neutral",
}: {
  points: Array<Point>;
  format: (difference: number) => string;
  /** "judged": a rise is good and a fall is bad. */
  tone?: "neutral" | "judged";
}) {
  const last = points.at(-1);
  const before = points.at(-2);
  if (!last || !before) return null;
  const difference = last.value - before.value;
  const text = format(Math.abs(difference));
  // Too small to show at the precision the figure is written in.
  if (difference === 0 || text === format(0)) {
    return <Caption>No change</Caption>;
  }
  const trend = difference > 0 ? "up" : "down";
  return (
    <div className="flex flex-wrap items-center gap-x-1.5">
      <MetricChange
        trend={trend}
        tone={tone === "neutral" ? "neutral" : undefined}
        className="text-xs [&_svg]:size-4"
      >
        {text}
      </MetricChange>
      <span className="text-muted-foreground text-xs">
        vs previous pipeline
      </span>
    </div>
  );
}

/**
 * One Repository's tests, from the newest finished pipeline on its coverage
 * branch: how many there are and how they ended, how long they and the
 * whole pipeline took, coverage, then the suites and the tests themselves.
 */
export function RepositoryTestsCard({
  repository,
}: {
  repository: RepositoryTests;
}) {
  const { tests, coverage } = repository;
  const history = tests?.history ?? [];
  const series = (pick: (reading: (typeof history)[number]) => number | null) =>
    history.flatMap((reading): Array<Point> => {
      const value = pick(reading);
      return value === null ? [] : [{ at: reading.at, value }];
    });
  const counts = series((reading) => reading.tests);
  const testTimes = series((reading) => reading.testSeconds);
  const pipelineTimes = series((reading) => reading.pipelineSeconds);
  const branch = tests?.branch ?? coverage?.branch ?? null;
  const problem = tests?.problem ?? coverage?.problem ?? null;
  const pipeline = tests?.pipeline ?? null;
  const tally = tests?.tally ?? null;
  const unlisted = tally && tests ? tally.total - tests.cases.length : 0;

  return (
    <Card className="gap-5 has-[[data-slot=accordion-item]]:pb-0">
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h3>
            <ExternalLink href={repository.webUrl}>
              {repository.name}
            </ExternalLink>
          </h3>
          <CategoryBadges repositoryId={repository.repositoryId} />
        </CardTitle>
        <CardDescription className="font-mono text-xs">
          {repository.gitlabPath}
        </CardDescription>
        {pipeline ? (
          <CardAction className="text-muted-foreground flex flex-wrap items-center justify-end gap-x-2 gap-y-1 text-xs">
            <span>
              Pipeline on{" "}
              <span className="text-foreground font-mono">{branch}</span>
            </span>
            <PipelineStatus status={pipeline.status} url={pipeline.url} />
            {pipeline.at ? (
              <time dateTime={pipeline.at} title={formatDateTime(pipeline.at)}>
                {timeAgo(pipeline.at)}
              </time>
            ) : null}
          </CardAction>
        ) : null}
      </CardHeader>

      {tests === null && coverage === null ? (
        <CardContent>
          <p className="text-muted-foreground text-sm">Not collected yet.</p>
        </CardContent>
      ) : problem ? (
        <CardContent>
          <p className="flex items-start gap-1.5 text-sm text-pretty">
            <TriangleAlertIcon
              aria-hidden
              className="text-warning mt-0.5 size-4 shrink-0"
            />
            <span>{problem}</span>
          </p>
        </CardContent>
      ) : (
        <>
          <CardContent className="grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-4">
            <Figure
              label="Tests"
              value={tally ? formatCount(tally.total) : null}
            >
              {tally ? (
                <>
                  <OutcomeBar tally={tally} />
                  <Moved
                    points={counts}
                    format={(difference) =>
                      plural(Math.round(difference), "test")
                    }
                  />
                  <TrendLine
                    points={counts}
                    measure="Number of tests"
                    format={(value) => plural(Math.round(value), "test")}
                  />
                </>
              ) : pipeline ? (
                <Caption>
                  No test report. A CI job needs{" "}
                  <code className="font-mono">artifacts:reports:junit</code>.
                </Caption>
              ) : (
                <Caption>
                  No recent pipeline on{" "}
                  <span className="font-mono">{branch}</span>
                </Caption>
              )}
            </Figure>

            <Figure
              label="Test time"
              value={
                tests?.testSeconds == null
                  ? null
                  : formatTime(tests.testSeconds)
              }
            >
              {tests?.testSeconds == null ? (
                <Caption>
                  {tally ? "Not in the test report" : "No test report"}
                </Caption>
              ) : (
                <>
                  <Moved points={testTimes} format={formatTime} />
                  <TrendLine
                    points={testTimes}
                    measure="Test time"
                    format={formatTime}
                  />
                </>
              )}
            </Figure>

            <Figure
              label="Pipeline time"
              value={
                pipeline?.seconds == null ? null : formatTime(pipeline.seconds)
              }
            >
              {pipeline?.seconds == null ? (
                <Caption>Not reported</Caption>
              ) : (
                <>
                  <Moved points={pipelineTimes} format={formatTime} />
                  <TrendLine
                    points={pipelineTimes}
                    measure="Pipeline time"
                    format={formatTime}
                  />
                </>
              )}
            </Figure>

            <Figure
              label="Coverage"
              value={
                coverage?.latest == null ? null : formatPercent(coverage.latest)
              }
            >
              {coverage?.latest == null ? (
                <Caption>
                  Not reported on <span className="font-mono">{branch}</span>
                </Caption>
              ) : (
                <>
                  <Moved
                    points={coverage.points}
                    tone="judged"
                    format={(difference) => {
                      const points = Math.round(difference * 10) / 10;
                      return `${points} ${points === 1 ? "point" : "points"}`;
                    }}
                  />
                  <TrendLine
                    points={coverage.points}
                    measure="Coverage"
                    format={formatPercent}
                    rising="good"
                  />
                </>
              )}
            </Figure>
          </CardContent>

          {tests && tally ? (
            <>
              <section className="border-t pt-4">
                <h4 className="px-(--card-spacing) pb-2 text-sm font-semibold">
                  Suites
                </h4>
                <SuitesTable
                  suites={tests.suites}
                  label={`Test suites of ${repository.name}`}
                />
              </section>

              {/* Closed unless something failed: a page of ten Repositories
                  stays readable, and a failure is never a click away. */}
              <AccordionItem
                render={<section className="border-t" />}
                defaultOpen={tally.failed > 0}
              >
                <AccordionTrigger
                  size="sm"
                  chevron="leading"
                  className="flex-wrap gap-x-2 gap-y-1 px-(--card-spacing) py-3"
                >
                  <span className="flex min-w-0 flex-1 items-baseline gap-2">
                    <h4 className="text-sm font-semibold">Tests</h4>
                    <span className="text-muted-foreground text-xs font-normal tabular-nums">
                      {unlisted > 0
                        ? `${formatCount(tests.cases.length)} of ${formatCount(tally.total)}`
                        : formatCount(tests.cases.length)}
                    </span>
                  </span>
                  {tally.failed > 0 ? (
                    <StatusTag tone="destructive" size="sm">
                      {formatCount(tally.failed)} failed
                    </StatusTag>
                  ) : null}
                </AccordionTrigger>
                <AccordionContent className="p-0 text-sm">
                  <div className="border-t">
                    <TestCasesTable
                      cases={tests.cases}
                      label={`Tests of ${repository.name}`}
                    />
                  </div>
                  {unlisted > 0 ? (
                    <p className="text-muted-foreground flex items-start gap-1.5 border-t px-(--card-spacing) py-3 text-xs text-pretty">
                      <InfoIcon
                        aria-hidden
                        className="mt-px size-3.5 shrink-0"
                      />
                      <span>
                        Failed and slowest tests only.{" "}
                        {pipeline?.url ? (
                          <ExternalLink
                            href={`${pipeline.url}/test_report`}
                            className="text-link underline"
                          >
                            See all {formatCount(tally.total)} in GitLab
                          </ExternalLink>
                        ) : null}
                      </span>
                    </p>
                  ) : null}
                </AccordionContent>
              </AccordionItem>
            </>
          ) : null}
        </>
      )}
    </Card>
  );
}
