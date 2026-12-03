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
} from "@teamwise/ui";

import { formatDate, plural } from "@/lib/format";
import { ExternalLink } from "@/components/dashboard/markers";

import {
  countAll,
  sortVulnerabilities,
  type VulnerabilityFilter,
} from "./quality-helpers";
import {
  OpenSeverities,
  SeverityBadge,
  VulnerabilityStateLabel,
} from "./severity";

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
  filter,
}: {
  pkg: PackageVulnerabilities;
  filter: VulnerabilityFilter;
}) {
  const listed = sortVulnerabilities(
    filter === "open"
      ? pkg.vulnerabilities.filter(
          (vulnerability) => vulnerability.state === "open"
        )
      : pkg.vulnerabilities
  );
  const manifest = (
    <span className="font-mono text-xs font-medium wrap-anywhere">
      {pkg.manifest}
    </span>
  );

  // Nothing to open under this filter: a plain row, not a dead button.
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
                <TableHead className="h-8 ps-9 text-xs">
                  Vulnerability
                </TableHead>
                <TableHead className="h-8 w-20 text-xs">Severity</TableHead>
                <TableHead className="h-8 w-24 text-xs">State</TableHead>
                {hasDependency ? (
                  <TableHead className="h-8 w-44 text-xs">Dependency</TableHead>
                ) : null}
                <TableHead className="h-8 w-24 text-xs">Detected</TableHead>
                {hasResolved ? (
                  <TableHead className="h-8 w-28 pe-3 text-xs">
                    Resolved
                  </TableHead>
                ) : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {listed.map((vulnerability) => {
                const open = vulnerability.state === "open";
                return (
                  <TableRow key={vulnerability.id}>
                    <TableCell
                      className={cn(
                        "min-w-48 ps-9 text-pretty whitespace-normal",
                        !open && "text-muted-foreground"
                      )}
                    >
                      <ExternalLink href={vulnerability.url}>
                        {vulnerability.title}
                      </ExternalLink>
                    </TableCell>
                    <TableCell>
                      <SeverityBadge
                        severity={vulnerability.severity}
                        quiet={!open}
                      />
                    </TableCell>
                    <TableCell>
                      <VulnerabilityStateLabel state={vulnerability.state} />
                    </TableCell>
                    {hasDependency ? (
                      <TableCell className="font-mono text-xs">
                        {vulnerability.dependency ?? ""}
                        {vulnerability.dependency && vulnerability.version ? (
                          <span className="text-muted-foreground">
                            {" "}
                            {vulnerability.version}
                          </span>
                        ) : null}
                      </TableCell>
                    ) : null}
                    <TableCell className="text-xs">
                      <Day at={vulnerability.detectedAt} />
                    </TableCell>
                    {hasResolved ? (
                      <TableCell className="pe-3 text-xs">
                        <Day at={vulnerability.resolvedAt} />
                      </TableCell>
                    ) : null}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </AccordionContent>
    </AccordionItem>
  );
}
