import { Fragment, useState } from "react";
import { Link } from "@tanstack/react-router";
import { RotateCcwIcon, SparklesIcon, TriangleAlertIcon } from "lucide-react";
import { toast } from "sonner";

import type {
  Finding,
  IssueDirectory,
  RepositoryDebt,
} from "@teamwise/contracts";
import {
  Alert,
  AlertDescription,
  AlertTitle,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  StatusTag,
  Table,
  TableBody,
  TableCell,
  TableFilterHead,
  TableHead,
  TableHeader,
  TableRow,
  TableSortHead,
} from "@teamwise/ui";

import { errorMessage } from "@/lib/api/client";
import { plural, timeAgo } from "@/lib/format";
import { useReopenFinding } from "@/hooks/api/use-insights";
import {
  byMaybe,
  byText,
  useFilters,
  usePages,
  useSort,
  type Facet,
} from "@/hooks/use-table";
import { AiText } from "@/components/ai/ai-text";
import { ExternalLink, IssueKeys } from "@/components/dashboard/markers";
import {
  ColumnFilter,
  FilterResults,
} from "@/components/dashboard/table-filters";
import { TablePager } from "@/components/dashboard/table-pager";
import { CategoryBadges } from "@/components/repositories/category-badges";

import { AcceptFindingDialog } from "./accept-finding-dialog";
import {
  formatCount,
  KIND_LABEL,
  peopleText,
  STATE_LABEL,
  STATES,
} from "./debt-helpers";
import { DebtOrder } from "./debt-order";
import { useModelOrder } from "./model-order";
import { TrackFindingDialog } from "./track-finding-dialog";

const STATE_TONE = {
  open: "warning",
  tracked: "info",
  accepted: "neutral",
} as const;

const FACETS = {
  area: { label: "Area", of: (finding) => finding.area },
  state: {
    label: "State",
    of: (finding) => STATE_LABEL[finding.state],
    order: STATES.map((state) => STATE_LABEL[state]),
  },
  kind: { label: "Why", of: (finding) => KIND_LABEL[finding.kind] },
} satisfies Record<string, Facet<Finding>>;

/** The Areas of a Repository, busiest first, with what each one carries. */
function AreasTable({ repository }: { repository: RepositoryDebt }) {
  return (
    <Table aria-label={`Areas of ${repository.name}`}>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead className="ps-(--card-spacing)">Area</TableHead>
          <TableHead className="text-end">Files</TableHead>
          <TableHead className="text-end">Lines</TableHead>
          <TableHead className="text-end">Changes</TableHead>
          <TableHead className="text-end">Fixes</TableHead>
          <TableHead className="text-end">Notes</TableHead>
          <TableHead className="pe-(--card-spacing) text-end">
            Open Findings
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {repository.areas.map((area) => (
          <TableRow key={area.name}>
            <TableCell className="ps-(--card-spacing) font-medium">
              {area.name}
            </TableCell>
            <TableCell className="text-end tabular-nums">
              {formatCount(area.files)}
            </TableCell>
            <TableCell className="text-end tabular-nums">
              {formatCount(area.lines)}
            </TableCell>
            <TableCell className="text-end tabular-nums">
              {formatCount(area.changes)}
            </TableCell>
            <TableCell
              className={
                area.fixes > 0
                  ? "text-destructive text-end font-medium tabular-nums"
                  : "text-muted-foreground text-end tabular-nums"
              }
            >
              {area.fixes}
            </TableCell>
            <TableCell className="text-end tabular-nums">
              {area.markers}
            </TableCell>
            <TableCell className="pe-(--card-spacing) text-end tabular-nums">
              {area.open}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function FindingsTable({
  repository,
  issues,
  order,
}: {
  repository: RepositoryDebt;
  issues: IssueDirectory;
  order: ReturnType<typeof useModelOrder>;
}) {
  const places = order.reading?.places ?? null;
  const references = order.note?.references ?? [];
  const reopen = useReopenFinding();
  const [accepting, setAccepting] = useState<Finding | null>(null);
  const [tracking, setTracking] = useState<Finding | null>(null);
  const filters = useFilters(repository.findings, FACETS);
  const { sorted, head } = useSort(filters.filtered, {
    path: (a, b) => byText(a.path, b.path),
    changes: (a, b) => a.changes - b.changes,
    fixes: (a, b) => a.fixes - b.fixes,
    notes: (a, b) => a.markers - b.markers,
    last: (a, b) =>
      byMaybe(a.lastChangedAt, b.lastChangedAt, (x, y) => byText(x, y)),
    // A file the model did not place comes after those it did.
    model: (a, b) =>
      byMaybe(
        places?.get(a.path)?.rank,
        places?.get(b.path)?.rank,
        (x, y) => x - y
      ),
  });
  const columns = places ? 8 : 7;
  const pages = usePages(sorted, 10, "findings");

  return (
    <div>
      <FilterResults
        filters={filters}
        shown={sorted.length}
        total={repository.findings.length}
        noun="Findings"
        size="default"
        className="border-y px-(--card-spacing) py-3"
      />
      <Table aria-label={`Findings in ${repository.name}`}>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableSortHead
              className="ps-(--card-spacing)"
              filter={<ColumnFilter filters={filters} column="area" />}
              {...head("path")}
            >
              File
            </TableSortHead>
            {places ? (
              <TableSortHead className="text-end" {...head("model")}>
                Model
              </TableSortHead>
            ) : null}
            <TableSortHead
              className="text-end"
              filter={<ColumnFilter filters={filters} column="kind" />}
              {...head("changes")}
            >
              Changes
            </TableSortHead>
            <TableSortHead {...head("fixes")}>Fixes</TableSortHead>
            <TableSortHead className="text-end" {...head("notes")}>
              Notes
            </TableSortHead>
            <TableHead>Changed by</TableHead>
            <TableSortHead {...head("last")}>Last changed</TableSortHead>
            <TableFilterHead
              className="pe-(--card-spacing)"
              filter={<ColumnFilter filters={filters} column="state" />}
            >
              State
            </TableFilterHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {pages.visible.length === 0 ? (
            <TableRow className="hover:bg-transparent">
              <TableCell
                colSpan={columns}
                className="text-muted-foreground px-(--card-spacing) py-6 text-center"
              >
                No Finding matches these filters.
              </TableCell>
            </TableRow>
          ) : (
            pages.visible.map((finding) => (
              <Fragment key={finding.key}>
                <TableRow
                  className={
                    places?.get(finding.path) ? "border-b-0" : undefined
                  }
                >
                  <TableCell className="min-w-56 ps-(--card-spacing) whitespace-normal">
                    <ExternalLink
                      href={finding.url}
                      className="font-mono text-xs font-medium break-all"
                    >
                      {finding.path}
                    </ExternalLink>
                    <div className="text-muted-foreground text-xs">
                      {finding.area} · {formatCount(finding.lines)} lines
                    </div>
                    {finding.worsened ? (
                      <div className="text-warning text-xs">
                        Accepted before, worse since
                        {finding.reason ? `: ${finding.reason}` : ""}
                      </div>
                    ) : finding.state === "accepted" && finding.reason ? (
                      <div className="text-muted-foreground text-xs text-pretty">
                        Accepted: {finding.reason}
                      </div>
                    ) : null}
                  </TableCell>
                  {places ? (
                    <TableCell className="text-end tabular-nums">
                      {places.get(finding.path) ? (
                        <span
                          title={`Where ${order.note?.model ?? "the model"} put it`}
                        >
                          {places.get(finding.path)!.rank}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">
                          Not placed
                        </span>
                      )}
                    </TableCell>
                  ) : null}
                  <TableCell className="text-end whitespace-nowrap tabular-nums">
                    {finding.changes}
                    <div className="text-muted-foreground text-xs">
                      {formatCount(finding.churn)} lines
                    </div>
                  </TableCell>
                  <TableCell className="whitespace-normal">
                    {finding.fixes === 0 ? (
                      <span className="text-muted-foreground">None</span>
                    ) : (
                      <span className="inline-flex flex-wrap items-center gap-1.5">
                        <span className="text-destructive font-medium tabular-nums">
                          {finding.fixes}
                        </span>
                        <IssueKeys
                          keys={finding.fixKeys}
                          issues={issues}
                          max={3}
                        />
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="text-end tabular-nums">
                    {finding.markers === 0 ? (
                      <span className="text-muted-foreground">0</span>
                    ) : (
                      <span
                        title={finding.samples
                          .map((sample) => `${sample.line}: ${sample.text}`)
                          .join("\n")}
                      >
                        {finding.markers}
                      </span>
                    )}
                  </TableCell>
                  <TableCell
                    className={
                      finding.people.total > 0 &&
                      finding.people.left === finding.people.total
                        ? "text-warning max-w-36 whitespace-normal"
                        : "text-muted-foreground max-w-36 whitespace-normal"
                    }
                  >
                    {peopleText(finding.people)}
                  </TableCell>
                  <TableCell className="text-muted-foreground whitespace-nowrap">
                    {finding.lastChangedAt
                      ? timeAgo(finding.lastChangedAt)
                      : "Not in this time"}
                  </TableCell>
                  <TableCell className="pe-(--card-spacing)">
                    <span className="inline-flex items-center gap-1">
                      <StatusTag tone={STATE_TONE[finding.state]} size="sm">
                        {STATE_LABEL[finding.state]}
                      </StatusTag>
                      {finding.state === "tracked" && finding.issueKey ? (
                        <ExternalLink
                          href={finding.issueUrl}
                          className="font-mono text-xs"
                        >
                          {finding.issueKey}
                        </ExternalLink>
                      ) : null}
                      {finding.state === "open" ? (
                        <>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setTracking(finding);
                            }}
                          >
                            Create issue
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setAccepting(finding);
                            }}
                          >
                            Accept
                          </Button>
                        </>
                      ) : (
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Reopen ${finding.path}`}
                          title="Reopen"
                          disabled={reopen.isPending}
                          onClick={() => {
                            reopen.mutate(finding.key, {
                              onError: (error) =>
                                toast.error(errorMessage(error)),
                            });
                          }}
                        >
                          <RotateCcwIcon />
                        </Button>
                      )}
                    </span>
                  </TableCell>
                </TableRow>
                {places?.get(finding.path) ? (
                  // What the model said of the file, apart from the figures.
                  <TableRow className="hover:bg-transparent">
                    <TableCell
                      colSpan={columns}
                      className="px-(--card-spacing) pt-0 pb-3 whitespace-normal"
                    >
                      <div className="text-muted-foreground flex max-w-4xl items-start gap-2 text-xs">
                        <SparklesIcon
                          aria-hidden
                          className="text-tertiary mt-0.5 size-3.5 shrink-0"
                        />
                        <AiText
                          className="text-xs"
                          content={[
                            places.get(finding.path)!.reason,
                            places.get(finding.path)!.nextStep
                              ? `**Next step:** ${places.get(finding.path)!.nextStep}`
                              : "",
                          ]
                            .filter(Boolean)
                            .join(" ")}
                          references={references}
                        />
                      </div>
                    </TableCell>
                  </TableRow>
                ) : null}
              </Fragment>
            ))
          )}
        </TableBody>
      </Table>
      <TablePager pages={pages} noun="Findings" />
      <TrackFindingDialog
        finding={tracking}
        onOpenChange={(open) => {
          if (!open) setTracking(null);
        }}
      />
      <AcceptFindingDialog
        finding={accepting}
        onOpenChange={(open) => {
          if (!open) setAccepting(null);
        }}
      />
    </div>
  );
}

/**
 * One Repository's technical debt: its Areas with what each carries, then
 * the files that stand out, hottest first.
 */
export function RepositoryDebtCard({
  repository,
  issues,
  windowDays,
}: {
  repository: RepositoryDebt;
  issues: IssueDirectory;
  windowDays: number;
}) {
  const { code } = repository;
  const order = useModelOrder(repository);
  return (
    <Card className="gap-4 pb-0">
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h3>
            <ExternalLink href={repository.webUrl}>
              {repository.name}
            </ExternalLink>
          </h3>
          <CategoryBadges repositoryId={repository.repositoryId} />
        </CardTitle>
        <CardDescription>
          {code ? (
            <>
              <span className="font-mono text-xs">{code.branch}</span> ·{" "}
              {plural(code.commits, "change")} in the last {windowDays} days ·{" "}
              {formatCount(code.files)} files, {formatCount(code.lines)} lines
              {code.lastCommitAt
                ? ` · last change ${timeAgo(code.lastCommitAt)}`
                : ""}
            </>
          ) : (
            <span className="font-mono text-xs">{repository.gitlabPath}</span>
          )}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4 px-0">
        {repository.problem ? (
          <div className="px-(--card-spacing)">
            <Alert variant="warning">
              <TriangleAlertIcon />
              <AlertTitle>
                The history of this Repository was not read
              </AlertTitle>
              <AlertDescription>
                {repository.problem} The connection check says what the token is
                missing.
              </AlertDescription>
            </Alert>
          </div>
        ) : null}
        {!code ? (
          repository.problem ? null : (
            <p className="text-muted-foreground px-(--card-spacing) pb-(--card-spacing) text-sm">
              Not cloned yet. The first fetch of a large Repository takes a
              while; press Refresh now to start it.
            </p>
          )
        ) : (
          <>
            <div>
              <div className="text-muted-foreground flex flex-wrap items-baseline justify-between gap-2 px-(--card-spacing) pb-2 text-sm">
                <span>
                  {repository.areasProposed
                    ? "Areas proposed from the folders."
                    : "Your Areas."}
                </span>
                <Link
                  to="/settings/areas"
                  className="text-foreground underline underline-offset-4"
                >
                  {repository.areasProposed ? "Name your own" : "Edit Areas"}
                </Link>
              </div>
              <AreasTable repository={repository} />
            </div>
            {repository.findings.length === 0 ? (
              <p className="text-muted-foreground border-t px-(--card-spacing) py-4 text-sm">
                No file here changes often enough or holds enough notes to stand
                out.
              </p>
            ) : (
              <>
                <DebtOrder repository={repository} order={order} />
                <FindingsTable
                  repository={repository}
                  issues={issues}
                  order={order}
                />
              </>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
