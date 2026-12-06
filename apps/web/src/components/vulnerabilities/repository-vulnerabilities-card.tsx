import type { VulnerabilitiesView } from "@teamwise/contracts";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@teamwise/ui";

import { ExternalLink } from "@/components/dashboard/markers";

import { VulnerabilitiesPanel } from "./vulnerabilities-panel";
import type { ShownVulnerabilities } from "./vulnerability-helpers";

type RepositoryVulnerabilities =
  VulnerabilitiesView["projects"][number]["repositories"][number];

/** One Repository: what dependency scanning found in each of its Packages. */
export function RepositoryVulnerabilitiesCard({
  repository,
  shown,
}: {
  repository: RepositoryVulnerabilities;
  shown: ShownVulnerabilities;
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
      <CardContent>
        <VulnerabilitiesPanel
          vulnerabilities={repository.vulnerabilities}
          shown={shown}
        />
      </CardContent>
    </Card>
  );
}
