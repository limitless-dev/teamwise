import { InfoIcon, TriangleAlertIcon } from "lucide-react";

import type { RepositoryVulnerabilities } from "@teamwise/contracts";
import { cn } from "@teamwise/ui";

import { usePages } from "@/hooks/use-table";
import { TablePager } from "@/components/dashboard/table-pager";

import { PackageRow } from "./package-row";
import { OpenSeverities } from "./severity";
import { countAll, type ShownVulnerabilities } from "./vulnerability-helpers";

/** What a reading from a lesser GitLab API leaves out. */
const SOURCE_NOTE: Record<string, string> = {
  graphql_basic:
    "This GitLab does not give dependency names or links for vulnerabilities, so they are left out.",
  rest: "This GitLab only lists findings without their manifest file, so they cannot be grouped by Package.",
};

function Stat({
  value,
  label,
  className,
}: {
  value: number;
  label: string;
  className?: string;
}) {
  return (
    <span className="inline-flex items-baseline gap-1.5">
      <span
        className={cn(
          "text-xl font-semibold tabular-nums",
          value === 0 && "text-muted-foreground",
          className
        )}
      >
        {value}
      </span>
      <span className="text-muted-foreground text-sm">{label}</span>
    </span>
  );
}

function Note({ children }: { children: string }) {
  return (
    <p className="text-muted-foreground flex items-start gap-1.5 text-xs text-pretty">
      <InfoIcon aria-hidden className="mt-px size-3.5 shrink-0" />
      <span>{children}</span>
    </p>
  );
}

/** The Packages of one Repository, a page at a time. */
function PackageList({
  packages,
  shown,
}: {
  packages: RepositoryVulnerabilities["packages"];
  shown: ShownVulnerabilities;
}) {
  const pages = usePages(packages, 10, "packages");
  return (
    <div className="overflow-hidden rounded-md border">
      <ul aria-label="Packages" className="divide-y">
        {pages.visible.map((package_) => (
          <PackageRow key={package_.manifest} pkg={package_} shown={shown} />
        ))}
      </ul>
      <TablePager
        pages={pages}
        noun="Packages"
        per="Packages per page"
        className="px-3"
      />
    </div>
  );
}

/** Dependency vulnerabilities of one Repository, Package by Package. */
export function VulnerabilitiesPanel({
  vulnerabilities,
  shown,
}: {
  vulnerabilities: RepositoryVulnerabilities | null;
  shown: ShownVulnerabilities;
}) {
  if (vulnerabilities === null) {
    return (
      <section className="flex min-w-0 flex-col gap-2">
        <p className="text-muted-foreground text-sm">Not collected yet.</p>
      </section>
    );
  }
  if (vulnerabilities.problem) {
    return (
      <section className="flex min-w-0 flex-col gap-2">
        <p className="flex items-start gap-1.5 text-sm text-pretty">
          <TriangleAlertIcon
            aria-hidden
            className="text-warning mt-0.5 size-4 shrink-0"
          />
          <span>{vulnerabilities.problem}</span>
        </p>
      </section>
    );
  }

  const open = countAll(vulnerabilities.open);
  const none =
    open + vulnerabilities.resolved + vulnerabilities.dismissed === 0 &&
    vulnerabilities.packages.length === 0;
  const sourceNote = vulnerabilities.source
    ? SOURCE_NOTE[vulnerabilities.source]
    : undefined;

  return (
    <section className="flex min-w-0 flex-col gap-3">
      {none ? (
        <p className="text-muted-foreground max-w-prose text-sm text-pretty">
          None were found. That is also what shows when dependency scanning does
          not run in this Repository&apos;s pipelines.
        </p>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
            <span className="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
              <Stat value={open} label="open" />
              <OpenSeverities counts={vulnerabilities.open} />
            </span>
            <Stat value={vulnerabilities.resolved} label="resolved" />
            <Stat value={vulnerabilities.dismissed} label="dismissed" />
          </div>

          {vulnerabilities.packages.length > 0 ? (
            <PackageList packages={vulnerabilities.packages} shown={shown} />
          ) : null}
        </>
      )}
      {vulnerabilities.truncated ? (
        <Note>
          GitLab has more vulnerabilities for this Repository than are shown
          here, so the counts are a lower bound.
        </Note>
      ) : null}
      {sourceNote ? <Note>{sourceNote}</Note> : null}
    </section>
  );
}
