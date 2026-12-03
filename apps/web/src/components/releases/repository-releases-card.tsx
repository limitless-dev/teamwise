import { useState } from "react";
import { TagIcon, TriangleAlertIcon } from "lucide-react";

import type { IssueDirectory, RepositoryReleases } from "@teamwise/contracts";
import {
  Button,
  Card,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@teamwise/ui";

import { formatDate, plural, timeAgo } from "@/lib/format";
import { ExternalLink, IssueKeys } from "@/components/dashboard/markers";
import { waitedFor } from "@/components/environments/gap-summary";

import { LISTED_RELEASES } from "./release-counts";

const LABEL = "text-muted-foreground text-xs font-medium";

/**
 * One Repository: its latest Release, what is on the production branch but
 * in no Release yet, and every Release newest first.
 */
export function RepositoryReleasesCard({
  repository,
  issues,
}: {
  repository: RepositoryReleases;
  issues: IssueDirectory;
}) {
  const [showAll, setShowAll] = useState(false);
  const { releases, unreleased, productionBranch } = repository;
  const latest = releases[0];
  const listed = showAll ? releases : releases.slice(0, LISTED_RELEASES);
  const branch = productionBranch ? (
    <code className="font-mono text-xs">{productionBranch}</code>
  ) : (
    "the production branch"
  );

  return (
    <Card className="gap-0 py-0">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 p-4">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h3 className="text-base font-semibold">{repository.name}</h3>
          <span className="text-muted-foreground font-mono text-xs">
            {repository.gitlabPath}
          </span>
        </div>
        <span className="text-muted-foreground text-xs">
          {productionBranch ? (
            <>
              Production branch{" "}
              <code className="text-foreground font-mono">
                {productionBranch}
              </code>
            </>
          ) : (
            "No Environment is marked as production"
          )}
        </span>
      </div>

      {repository.problem !== null ? (
        <p className="text-muted-foreground flex items-start gap-1.5 border-t px-4 py-3 text-sm">
          <TriangleAlertIcon
            aria-hidden
            className="text-warning mt-0.5 size-4 shrink-0"
          />
          <span className="text-pretty">{repository.problem}</span>
        </p>
      ) : !latest && unreleased === null ? (
        <p className="text-muted-foreground border-t px-4 py-3 text-sm">
          No Release yet.
        </p>
      ) : (
        <>
          <dl className="grid gap-x-8 gap-y-4 border-t p-4 md:grid-cols-2">
            <div className="space-y-1.5">
              <dt className={LABEL}>Latest Release</dt>
              <dd className="space-y-1.5">
                {latest ? (
                  <>
                    <div className="flex flex-wrap items-baseline gap-x-2">
                      <ExternalLink
                        href={latest.url}
                        className="inline-flex items-center gap-1.5 font-mono font-medium"
                      >
                        <TagIcon
                          aria-hidden
                          className="text-muted-foreground size-3.5 self-center"
                        />
                        {latest.tag}
                      </ExternalLink>
                      <span className="text-muted-foreground">
                        {latest.at
                          ? `${formatDate(latest.at)}, ${timeAgo(latest.at)}`
                          : "No date on the tag"}
                      </span>
                    </div>
                    {latest.commitCount !== null ? (
                      <div className="tabular-nums">
                        {plural(latest.commitCount, "commit")} since the Release
                        before it
                      </div>
                    ) : null}
                    <IssueKeys keys={latest.issueKeys} issues={issues} />
                  </>
                ) : (
                  <span className="text-muted-foreground">No Release yet.</span>
                )}
              </dd>
            </div>
            <div className="space-y-1.5">
              <dt className={LABEL}>Not yet in a Release</dt>
              <dd className="space-y-1.5">
                {unreleased === null ? (
                  <span className="text-muted-foreground">
                    {latest
                      ? "Could not be measured."
                      : "No Release yet, so there is nothing to compare against."}
                  </span>
                ) : unreleased.count === 0 ? (
                  <span className="text-muted-foreground">
                    Nothing. Every commit on {branch} is in a Release.
                  </span>
                ) : (
                  <>
                    <div>
                      <span className="font-medium tabular-nums">
                        {plural(unreleased.count, "commit")}
                      </span>{" "}
                      on {branch}
                      {unreleased.oldestAt ? (
                        <span className="text-muted-foreground">
                          , oldest for {waitedFor(unreleased.oldestAt)}
                        </span>
                      ) : null}
                    </div>
                    <IssueKeys keys={unreleased.issueKeys} issues={issues} />
                  </>
                )}
              </dd>
            </div>
          </dl>

          {releases.length > 0 ? (
            <div className="border-t">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="ps-4">Release</TableHead>
                    <TableHead>Made</TableHead>
                    <TableHead className="text-end">Commits</TableHead>
                    <TableHead className="w-full ps-6 pe-4">
                      Jira issues
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {listed.map((release) => (
                    <TableRow key={release.tag}>
                      <TableCell className="ps-4 font-mono">
                        <ExternalLink href={release.url}>
                          {release.tag}
                        </ExternalLink>
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {release.at ? formatDate(release.at) : "No date"}
                      </TableCell>
                      <TableCell className="text-end tabular-nums">
                        {release.commitCount}
                      </TableCell>
                      <TableCell className="ps-6 pe-4 whitespace-normal">
                        <IssueKeys keys={release.issueKeys} issues={issues} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              {releases.length > LISTED_RELEASES ? (
                <div className="flex justify-end border-t px-4 py-2">
                  <Button
                    variant="link"
                    size="xs"
                    className="h-auto px-0"
                    onClick={() => {
                      setShowAll((value) => !value);
                    }}
                  >
                    {showAll
                      ? "Show fewer"
                      : `Show all ${releases.length} Releases`}
                  </Button>
                </div>
              ) : null}
            </div>
          ) : null}
        </>
      )}
    </Card>
  );
}
