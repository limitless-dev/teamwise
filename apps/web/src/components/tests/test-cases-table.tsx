import type { TestCase, TestStatus } from "@teamwise/contracts";
import {
  StatusTag,
  Table,
  TableBody,
  TableCell,
  TableFilterHead,
  TableHeader,
  TableRow,
  TableSortHead,
} from "@teamwise/ui";

import {
  byMaybe,
  byText,
  useFilters,
  usePages,
  useSort,
  type Facet,
} from "@/hooks/use-table";
import {
  ColumnFilter,
  FilterResults,
} from "@/components/dashboard/table-filters";
import { TablePager } from "@/components/dashboard/table-pager";

import { formatTime, STATUS_LABEL, STATUSES } from "./test-helpers";

const TONE: Record<TestStatus, "destructive" | "success" | "neutral"> = {
  failed: "destructive",
  passed: "success",
  skipped: "neutral",
};

/** What a column of tests can be filtered by. */
const FACETS = {
  status: {
    label: "Result",
    of: (test) => STATUS_LABEL[test.status],
    order: STATUSES.map((status) => STATUS_LABEL[status]),
  },
  suite: { label: "Suite", of: (test) => test.suite },
} satisfies Record<string, Facet<TestCase>>;

/**
 * The tests of one run with the time each took: failed ones first, then the
 * slowest, which is the order they arrive in and the one the table returns to.
 */
export function TestCasesTable({
  cases,
  label,
}: {
  cases: Array<TestCase>;
  /** Names the table for screen readers. */
  label: string;
}) {
  const filters = useFilters(cases, FACETS);
  const { sorted, head } = useSort(filters.filtered, {
    name: (a, b) => byText(a.name, b.name),
    status: (a, b) => STATUSES.indexOf(a.status) - STATUSES.indexOf(b.status),
    suite: (a, b) => byText(a.suite, b.suite),
    time: (a, b) => byMaybe(a.seconds, b.seconds, (x, y) => x - y),
  });
  const pages = usePages(sorted, 10, "tests");

  return (
    <div>
      <FilterResults
        filters={filters}
        shown={sorted.length}
        total={cases.length}
        noun="tests"
        size="default"
        className="border-b px-(--card-spacing) py-3"
      />
      <Table aria-label={label}>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableSortHead className="ps-(--card-spacing)" {...head("name")}>
              Test
            </TableSortHead>
            <TableSortHead
              filter={<ColumnFilter filters={filters} column="suite" />}
              {...head("suite")}
            >
              Suite
            </TableSortHead>
            <TableFilterHead
              filter={<ColumnFilter filters={filters} column="status" />}
            >
              Result
            </TableFilterHead>
            <TableSortHead
              className="pe-(--card-spacing) text-end"
              {...head("time")}
            >
              Time
            </TableSortHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {pages.visible.length === 0 ? (
            <TableRow className="hover:bg-transparent">
              <TableCell
                colSpan={4}
                className="text-muted-foreground px-(--card-spacing) py-6 text-center"
              >
                No test matches these filters.
              </TableCell>
            </TableRow>
          ) : (
            pages.visible.map((test, index) => (
              <TableRow
                // A report can name two tests alike; the position tells them apart.
                key={`${test.suite}|${test.group ?? ""}|${test.name}|${pages.from + index}`}
              >
                <TableCell className="ps-(--card-spacing) whitespace-normal">
                  <div className="font-medium text-pretty">{test.name}</div>
                  {(test.file ?? test.group) ? (
                    <div className="text-muted-foreground font-mono text-xs break-all">
                      {test.file ?? test.group}
                    </div>
                  ) : null}
                </TableCell>
                <TableCell className="text-muted-foreground whitespace-nowrap">
                  {test.suite}
                </TableCell>
                <TableCell>
                  <StatusTag tone={TONE[test.status]} size="sm">
                    {STATUS_LABEL[test.status]}
                  </StatusTag>
                </TableCell>
                <TableCell className="pe-(--card-spacing) text-end whitespace-nowrap tabular-nums">
                  {test.seconds === null ? (
                    <span className="text-muted-foreground">Not timed</span>
                  ) : (
                    formatTime(test.seconds)
                  )}
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
      <TablePager pages={pages} noun="tests" />
    </div>
  );
}
