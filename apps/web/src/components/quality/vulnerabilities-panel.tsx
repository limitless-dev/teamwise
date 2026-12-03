import { InfoIcon, TriangleAlertIcon } from "lucide-react";

import type { RepositoryVulnerabilities } from "@teamwise/contracts";
import { cn } from "@teamwise/ui";

import { PackageRow } from "./package-row";
import { countAll, type VulnerabilityFilter } from "./quality-helpers";
import { OpenSeverities } from "./severity";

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

/** Dependency vulnerabilities of one Repository, Package by Package. */
export function VulnerabilitiesPanel({
  vulnerabilities,
  filter,
}: {
  vulnerabilities: RepositoryVulnerabilities | null;
  filter: VulnerabilityFilter;
}) {
  const heading = (
    <h4 className="text-muted-foreground text-xs font-medium tracking-wide uppercase">
      Vulnerabilities
    </h4>
  );

  if (vulnerabilities === null) {
    return (
      <section className="flex min-w-0 flex-col gap-2">
        {heading}
        <p className="text-muted-foreground text-sm">Not collected yet.</p>
      </section>
    );
  }
  if (vulnerabilities.problem) {
    return (
      <section className="flex min-w-0 flex-col gap-2">
        {heading}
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
      {heading}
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
            <ul
              aria-label="Packages"
              className="divide-y overflow-hidden rounded-md border"
            >
              {vulnerabilities.packages.map((package_) => (
                <PackageRow
                  key={package_.manifest}
                  pkg={package_}
                  filter={filter}
                />
              ))}
            </ul>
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
