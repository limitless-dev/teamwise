import { CircleCheckIcon, CircleDashedIcon } from "lucide-react";

import type { JiraVersionInfo } from "@teamwise/contracts";
import {
  Card,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@teamwise/ui";

import { daysUntil, formatDate } from "@/lib/format";
import { usePages } from "@/hooks/use-table";
import { TablePager } from "@/components/dashboard/table-pager";

/**
 * Jira's fix versions for one Project. They are Jira's plan, kept apart from
 * Releases, which are tags in GitLab.
 */
export function JiraVersionsCard({
  versions,
}: {
  versions: Array<JiraVersionInfo>;
}) {
  const pages = usePages(versions, 10, "jira-versions");
  return (
    <Card className="gap-0 py-0">
      <div className="space-y-0.5 p-4">
        <h3 className="text-base font-semibold">Jira versions</h3>
        <p className="text-muted-foreground text-sm text-pretty">
          Jira&apos;s own plan for what ships when. A Jira version is not a
          Release: Releases are the GitLab tags above.
        </p>
      </div>
      {versions.length === 0 ? (
        <p className="text-muted-foreground border-t px-4 py-3 text-sm">
          No Jira versions were found for this Project.
        </p>
      ) : (
        <div className="border-t">
          <Table>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="ps-4">Jira version</TableHead>
                <TableHead>Jira project</TableHead>
                <TableHead>In Jira</TableHead>
                <TableHead className="w-full pe-4">Release date</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pages.visible.map((version) => {
                const passed =
                  !version.released &&
                  version.releaseDate !== null &&
                  daysUntil(version.releaseDate) < 0;
                return (
                  <TableRow key={`${version.projectKey}:${version.name}`}>
                    <TableCell className="ps-4 font-medium">
                      {version.name}
                    </TableCell>
                    <TableCell className="text-muted-foreground font-mono text-xs">
                      {version.projectKey}
                    </TableCell>
                    <TableCell>
                      {version.released ? (
                        <span className="text-success inline-flex items-center gap-1 text-xs">
                          <CircleCheckIcon aria-hidden className="size-3.5" />
                          Released
                        </span>
                      ) : (
                        <span className="text-muted-foreground inline-flex items-center gap-1 text-xs">
                          <CircleDashedIcon aria-hidden className="size-3.5" />
                          Not released
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="pe-4">
                      {version.releaseDate === null ? (
                        <span className="text-muted-foreground">No date</span>
                      ) : passed ? (
                        <span className="text-warning">
                          {formatDate(version.releaseDate)}, date has passed
                        </span>
                      ) : (
                        formatDate(version.releaseDate)
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
          <TablePager pages={pages} noun="Jira versions" className="px-4" />
        </div>
      )}
    </Card>
  );
}
