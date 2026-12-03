import type { QualityView } from "@teamwise/contracts";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@teamwise/ui";

import { ExternalLink } from "@/components/dashboard/markers";

import { CoveragePanel } from "./coverage-panel";
import type { VulnerabilityFilter } from "./quality-helpers";
import { VulnerabilitiesPanel } from "./vulnerabilities-panel";

type RepositoryQuality =
  QualityView["projects"][number]["repositories"][number];

/** One Repository: its test coverage beside its dependency vulnerabilities. */
export function RepositoryQualityCard({
  repository,
  filter,
}: {
  repository: RepositoryQuality;
  filter: VulnerabilityFilter;
}) {
  return (
    <Card className="gap-4">
      <CardHeader>
        <CardTitle>
          <h3>
            <ExternalLink href={repository.webUrl}>
              {repository.name}
            </ExternalLink>
          </h3>
        </CardTitle>
        <CardDescription className="font-mono text-xs">
          {repository.gitlabPath}
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-x-8 gap-y-6 md:grid-cols-[15rem_minmax(0,1fr)]">
        <CoveragePanel coverage={repository.coverage} />
        <div className="md:border-s md:ps-8">
          <VulnerabilitiesPanel
            vulnerabilities={repository.vulnerabilities}
            filter={filter}
          />
        </div>
      </CardContent>
    </Card>
  );
}
