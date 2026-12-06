import type { PackageVulnerabilities } from "@teamwise/contracts";
import {
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
  cn,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableSortHead,
} from "@teamwise/ui";

import { formatDate, plural } from "@/lib/format";
import { byMaybe, byText, usePages, useSort } from "@/hooks/use-table";
import { ExternalLink } from "@/components/dashboard/markers";
import { TablePager } from "@/components/dashboard/table-pager";

import {
  OpenSeverities,
  SeverityBadge,
  VulnerabilityStateLabel,
} from "./severity";
import {
  countAll,
  SEVERITIES,
  sortVulnerabilities,
  type ShownVulnerabilities,
} from "./vulnerability-helpers";

function Day({ at }: { at: string | null }) {
  return at ? (
    <time dateTime={at}>{formatDate(at)}</time>
  ) : (
    <span className="text-muted-foreground">
      <span aria-hidden>·</span>
      <span className="sr-only">Not known</span>
    </span>
  );
}

/** What the Package's row says about it before it is opened. */
function Counts({ pkg }: { pkg: PackageVulnerabilities }) {
  const open = countAll(pkg.open);
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
      {open > 0 ? (
        <OpenSeverities counts={pkg.open} />
      ) : (
        <span className="text-muted-foreground text-xs">None open</span>
      )}
      <span className="text-muted-foreground text-xs tabular-nums">
        {pkg.resolved} resolved · {pkg.dismissed} dismissed
      </span>
    </span>
  );
}

/** One Package: its manifest, its counts, and its vulnerabilities on demand. */
export function PackageRow({
  pkg,
  shown,
}: {
  pkg: PackageVulnerabilities;
  /** What the screen is showing; this Package lists those of its own. */
  shown: ShownVulnerabilities;
}) {
  // Open ones first, worst first: the order the table starts in and returns to.
  const listed = sortVulnerabilities(
    pkg.vulnerabilities.filter((vulnerability) => shown.has(vulnerability))
  );
  const { sorted, head } = useSort(listed, {
    severity: (a, b) =>
      SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity),
    dependency: (a, b) => byMaybe(a.dependency, b.dependency, byText),
    detected: (a, b) => byMaybe(a.detectedAt, b.detectedAt, byText),
    resolved: (a, b) => byMaybe(a.resolvedAt, b.resolvedAt, byText),
  });
  const pages = usePages(sorted, 10, "vulnerabilities");
  const manifest = (
    <span className="font-mono text-xs font-medium wrap-anywhere">
      {pkg.manifest}
    </span>
  );

  // Nothing of this Package is showing: a plain row, not a dead button.
  if (listed.length === 0) {
    return (
      <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3 py-2.5 ps-9">
        {manifest}
        <Counts pkg={pkg} />
      </li>
    );
  }

  const hasDependency = listed.some(
    (vulnerability) => vulnerability.dependency !== null
  );
  const hasResolved = listed.some(
    (vulnerability) => vulnerability.resolvedAt !== null
  );

  return (
    <AccordionItem
      render={<li />}
      defaultOpen={pkg.open.critical + pkg.open.high > 0}
    >
      <AccordionTrigger
        size="sm"
        chevron="leading"
        className="flex-wrap gap-x-2 gap-y-1 px-3 py-2.5 font-normal"
      >
        <span className="flex min-w-0 flex-1 items-center gap-2">
          {manifest}
          <span className="sr-only">
            : {plural(listed.length, "vulnerability", "vulnerabilities")} listed
          </span>
        </span>
        <Counts pkg={pkg} />
      </AccordionTrigger>
      <AccordionContent className="p-0 text-sm">
        <div className="border-t">
          <Table aria-label={`Vulnerabilities in ${pkg.manifest}`}>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="h-8 ps-9 pe-2.5 text-xs">
                  Vulnerability
                </TableHead>
                <TableSortHead
                  className="h-8 px-2.5 text-xs"
                  {...head("severity")}
                >
                  Severity
                </TableSortHead>
                <TableHead className="h-8 px-2.5 text-xs">State</TableHead>
                {hasDependency ? (
                  <TableSortHead
                    className="h-8 px-2.5 text-xs"
                    {...head("dependency")}
                  >
                    Dependency
                  </TableSortHead>
                ) : null}
                <TableSortHead
                  className="h-8 px-2.5 text-xs"
                  {...head("detected")}
                >
                  Detected
                </TableSortHead>
                {hasResolved ? (
                  <TableSortHead
                    className="h-8 ps-2.5 pe-3 text-xs"
                    {...head("resolved")}
                  >
                    Resolved
                  </TableSortHead>
                ) : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {pages.visible.map((vulnerability) => {
                const open = vulnerability.state === "open";
                return (
                  <TableRow key={vulnerability.id}>
                    <TableCell
                      className={cn(
                        "min-w-44 ps-9 pe-2.5 text-pretty whitespace-normal",
                        !open && "text-muted-foreground"
                      )}
                    >
                      <ExternalLink href={vulnerability.url}>
                        {vulnerability.title}
                      </ExternalLink>
                    </TableCell>
                    <TableCell className="px-2.5">
                      <SeverityBadge
                        severity={vulnerability.severity}
                        quiet={!open}
                      />
                    </TableCell>
                    <TableCell className="px-2.5">
                      <VulnerabilityStateLabel state={vulnerability.state} />
                    </TableCell>
                    {hasDependency ? (
                      <TableCell className="px-2.5 font-mono text-xs">
                        {vulnerability.dependency ?? ""}
                        {vulnerability.dependency && vulnerability.version ? (
                          <span className="text-muted-foreground">
                            {" "}
                            {vulnerability.version}
                          </span>
                        ) : null}
                      </TableCell>
                    ) : null}
                    <TableCell className="px-2.5 text-xs">
                      <Day at={vulnerability.detectedAt} />
                    </TableCell>
                    {hasResolved ? (
                      <TableCell className="ps-2.5 pe-3 text-xs">
                        <Day at={vulnerability.resolvedAt} />
                      </TableCell>
                    ) : null}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
          <TablePager
            pages={pages}
            noun="vulnerabilities"
            className="ps-9 pe-3"
          />
        </div>
      </AccordionContent>
    </AccordionItem>
  );
}
