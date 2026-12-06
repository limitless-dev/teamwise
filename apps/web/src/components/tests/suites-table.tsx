import type { TestSuite } from "@teamwise/contracts";
import {
  cn,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableSortHead,
} from "@teamwise/ui";

import { byMaybe, byText, usePages, useSort } from "@/hooks/use-table";
import { TablePager } from "@/components/dashboard/table-pager";

import { formatCount, formatTime } from "./test-helpers";

/**
 * The suites of one run: how many tests each holds, how they ended and where
 * the test time goes. The bar is each suite's share of the longest one.
 */
export function SuitesTable({
  suites,
  label,
}: {
  suites: Array<TestSuite>;
  /** Names the table for screen readers. */
  label: string;
}) {
  // Longest first is how the suites arrive, and what the table returns to.
  const { sorted, head } = useSort(suites, {
    name: (a, b) => byText(a.name, b.name),
    tests: (a, b) => a.tally.total - b.tally.total,
    failed: (a, b) => a.tally.failed - b.tally.failed,
    skipped: (a, b) => a.tally.skipped - b.tally.skipped,
    time: (a, b) => byMaybe(a.seconds, b.seconds, (x, y) => x - y),
  });
  const pages = usePages(sorted, 10, "suites");
  const longest = Math.max(0, ...suites.map((suite) => suite.seconds ?? 0));
  const timed = suites.some((suite) => suite.seconds !== null);

  return (
    <div>
      <Table aria-label={label}>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableSortHead className="ps-(--card-spacing)" {...head("name")}>
              Suite
            </TableSortHead>
            <TableSortHead className="text-end" {...head("tests")}>
              Tests
            </TableSortHead>
            <TableSortHead className="text-end" {...head("failed")}>
              Failed
            </TableSortHead>
            <TableSortHead className="text-end" {...head("skipped")}>
              Skipped
            </TableSortHead>
            {timed ? (
              <>
                <TableSortHead className="text-end" {...head("time")}>
                  Test time
                </TableSortHead>
                <TableHead className="w-1/4 pe-(--card-spacing)">
                  <span className="sr-only">Share of the longest suite</span>
                </TableHead>
              </>
            ) : null}
          </TableRow>
        </TableHeader>
        <TableBody>
          {pages.visible.map((suite) => (
            <TableRow key={suite.name}>
              <TableCell className="ps-(--card-spacing) font-medium">
                {suite.name}
              </TableCell>
              <TableCell className="text-end tabular-nums">
                {formatCount(suite.tally.total)}
              </TableCell>
              <TableCell
                className={cn(
                  "text-end tabular-nums",
                  suite.tally.failed > 0
                    ? "text-destructive font-medium"
                    : "text-muted-foreground"
                )}
              >
                {formatCount(suite.tally.failed)}
              </TableCell>
              <TableCell className="text-muted-foreground text-end tabular-nums">
                {formatCount(suite.tally.skipped)}
              </TableCell>
              {timed ? (
                <>
                  <TableCell className="text-end whitespace-nowrap tabular-nums">
                    {suite.seconds === null ? "" : formatTime(suite.seconds)}
                  </TableCell>
                  <TableCell className="pe-(--card-spacing)">
                    {suite.seconds !== null && longest > 0 ? (
                      <div
                        aria-hidden
                        className="bg-info-solid h-2 min-w-1 rounded-full"
                        style={{
                          width: `${(suite.seconds / longest) * 100}%`,
                        }}
                      />
                    ) : null}
                  </TableCell>
                </>
              ) : null}
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <TablePager pages={pages} noun="suites" />
    </div>
  );
}
