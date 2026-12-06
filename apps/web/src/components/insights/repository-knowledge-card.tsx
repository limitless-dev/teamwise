import { useState } from "react";
import { BookOpenIcon, TriangleAlertIcon } from "lucide-react";

import type {
  AreaKnowledge,
  AreaStanding,
  RepositoryKnowledge,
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
  cn,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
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

import { timeAgo } from "@/lib/format";
import {
  useAiStatus,
  useOnboarding,
  useWriteOnboarding,
} from "@/hooks/api/use-ai";
import { byText, useFilters, useSort, type Facet } from "@/hooks/use-table";
import { ExternalLink } from "@/components/dashboard/markers";
import {
  ColumnFilter,
  FilterResults,
} from "@/components/dashboard/table-filters";
import { CategoryBadges } from "@/components/repositories/category-badges";

import { AiPack } from "./ai-pack";
import { formatCount } from "./debt-helpers";
import {
  percent,
  STANDING_LABEL,
  STANDINGS,
  standingText,
} from "./knowledge-helpers";

const TONE: Record<
  AreaStanding,
  "destructive" | "warning" | "success" | "neutral"
> = {
  orphaned: "destructive",
  single_owner: "warning",
  shared: "success",
  unknown: "neutral",
};

const FACETS = {
  standing: {
    label: "Knowledge",
    of: (area) => STANDING_LABEL[area.standing],
    order: STANDINGS.map((standing) => STANDING_LABEL[standing]),
  },
} satisfies Record<string, Facet<AreaKnowledge>>;

/** How many holders are named before the rest are only counted. */
const NAMED = 4;

/**
 * Who holds the Knowledge of an Area, as one bar and the names under it:
 * people still here in the strong colour, those who have left greyed.
 */
function Holders({
  area,
  whatIf,
}: {
  area: AreaKnowledge;
  /** The Member the page is worked out without: shown as gone. */
  whatIf: string | null;
}) {
  const gone = (holder: AreaKnowledge["holders"][number]) =>
    holder.standing === "left" ||
    (whatIf !== null && holder.memberId === whatIf);
  if (area.holders.length === 0) {
    return <span className="text-muted-foreground">Nobody yet</span>;
  }
  const rest = area.holders.length - NAMED;
  return (
    <div className="flex min-w-64 flex-col gap-1.5">
      <div
        aria-hidden
        className="bg-muted flex h-1.5 w-full gap-px overflow-hidden rounded-full"
      >
        {area.holders.map((holder, index) => (
          <span
            key={holder.id}
            style={{ width: `${holder.share * 100}%` }}
            className={cn(
              gone(holder)
                ? "bg-muted-foreground/40"
                : index === 0 || holder.id === area.owner?.id
                  ? "bg-primary"
                  : "bg-primary/50"
            )}
          />
        ))}
      </div>
      <ul className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs">
        {area.holders.slice(0, NAMED).map((holder) => (
          <li
            key={holder.id}
            className={
              gone(holder) ? "text-muted-foreground" : "text-foreground"
            }
            title={[
              `${formatCount(holder.lines)} lines still standing`,
              holder.reviews > 0 ? `${holder.reviews} reviewed` : null,
              holder.lastAt ? `last there ${timeAgo(holder.lastAt)}` : null,
            ]
              .filter(Boolean)
              .join(", ")}
          >
            {holder.name}{" "}
            <span className="tabular-nums">{percent(holder.share)}</span>
            {holder.standing === "left" ? (
              <span> · left</span>
            ) : gone(holder) ? (
              <span> · if gone</span>
            ) : holder.standing === "unsorted" ? (
              <span className="text-muted-foreground"> · not sorted</span>
            ) : null}
          </li>
        ))}
        {rest > 0 ? (
          <li className="text-muted-foreground">+{rest} more</li>
        ) : null}
      </ul>
    </div>
  );
}

/** An inner component, so the guide is read only once the dialog is open. */
function GuideBody({
  repository,
  area,
}: {
  repository: RepositoryKnowledge;
  area: AreaKnowledge;
}) {
  const guide = useOnboarding(repository.repositoryId, area.name);
  const write = useWriteOnboarding(repository.repositoryId, area.name);
  return (
    <AiPack
      note={guide.data}
      loading={guide.isPending}
      writing={write.isPending}
      error={write.error ?? guide.error}
      about="A model reads the beginning of the Area's busiest files and writes what to read first, who to ask and what to be careful of. Written only when you ask."
      askLabel="Write the guide"
      onWrite={() => {
        write.mutate();
      }}
    />
  );
}

/** One Repository's Areas with who knows each, worst off first. */
export function RepositoryKnowledgeCard({
  repository,
  whatIf,
}: {
  repository: RepositoryKnowledge;
  /** The Member the page is being worked out without, if any. */
  whatIf: string | null;
}) {
  const ai = useAiStatus();
  const [guide, setGuide] = useState<AreaKnowledge | null>(null);
  const filters = useFilters(repository.areas, FACETS);
  const { sorted, head } = useSort(filters.filtered, {
    name: (a, b) => byText(a.name, b.name),
    lines: (a, b) => a.lines - b.lines,
    standing: (a, b) =>
      STANDINGS.indexOf(a.standing) - STANDINGS.indexOf(b.standing),
  });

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
          {repository.read
            ? repository.read.files < repository.read.of
              ? `Lines attributed in ${formatCount(repository.read.files)} of ${formatCount(repository.read.of)} files so far; the rest follow at the next refresh.`
              : `${repository.areasProposed ? "Areas proposed from the folders" : "Your Areas"}, from who wrote the lines that stand in ${formatCount(repository.read.of)} files and who reviewed changes to them.`
            : repository.gitlabPath}
        </CardDescription>
      </CardHeader>
      <CardContent className="px-0">
        {repository.problem ? (
          <div className="px-(--card-spacing) pb-(--card-spacing)">
            <Alert variant="warning">
              <TriangleAlertIcon />
              <AlertTitle>
                The history of this Repository was not read
              </AlertTitle>
              <AlertDescription>{repository.problem}</AlertDescription>
            </Alert>
          </div>
        ) : null}
        {!repository.read ? (
          repository.problem ? null : (
            <p className="text-muted-foreground px-(--card-spacing) pb-(--card-spacing) text-sm">
              Not read yet. Press Refresh now to clone it and work out who wrote
              what.
            </p>
          )
        ) : (
          <>
            <FilterResults
              filters={filters}
              shown={sorted.length}
              total={repository.areas.length}
              noun="Areas"
              size="default"
              className="border-y px-(--card-spacing) py-3"
            />
            <Table aria-label={`Areas of ${repository.name}`}>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableSortHead
                    className="ps-(--card-spacing)"
                    {...head("name")}
                  >
                    Area
                  </TableSortHead>
                  <TableSortHead className="text-end" {...head("lines")}>
                    Lines
                  </TableSortHead>
                  <TableHead>Who knows it</TableHead>
                  <TableSortHead
                    filter={
                      <ColumnFilter filters={filters} column="standing" />
                    }
                    {...head("standing")}
                  >
                    Knowledge
                  </TableSortHead>
                  {ai.data?.configured ? (
                    <TableFilterHead className="pe-(--card-spacing)">
                      <span className="sr-only">Guide</span>
                    </TableFilterHead>
                  ) : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {sorted.map((area) => {
                  const changed =
                    whatIf !== null &&
                    area.before !== null &&
                    area.before !== area.standing;
                  return (
                    <TableRow
                      key={area.name}
                      className={changed ? "bg-warning-subtle/40" : undefined}
                    >
                      <TableCell className="ps-(--card-spacing) font-medium">
                        {area.name}
                        <div className="text-muted-foreground text-xs font-normal">
                          {formatCount(area.files)} files
                        </div>
                      </TableCell>
                      <TableCell className="text-end tabular-nums">
                        {formatCount(area.lines)}
                      </TableCell>
                      <TableCell className="whitespace-normal">
                        <Holders area={area} whatIf={whatIf} />
                      </TableCell>
                      <TableCell className="max-w-72 whitespace-normal">
                        <span className="inline-flex flex-wrap items-center gap-1.5">
                          <StatusTag tone={TONE[area.standing]} size="sm">
                            {STANDING_LABEL[area.standing]}
                          </StatusTag>
                          {changed ? (
                            <span className="text-muted-foreground text-xs">
                              today:{" "}
                              {STANDING_LABEL[area.before!].toLowerCase()}
                            </span>
                          ) : null}
                        </span>
                        <div className="text-muted-foreground mt-1 text-xs text-pretty">
                          {standingText(area)}
                        </div>
                      </TableCell>
                      {ai.data?.configured ? (
                        <TableCell className="pe-(--card-spacing) text-end">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setGuide(area);
                            }}
                          >
                            <BookOpenIcon data-icon="inline-start" />
                            Guide
                          </Button>
                        </TableCell>
                      ) : null}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </>
        )}
      </CardContent>
      <Dialog
        open={guide !== null}
        onOpenChange={(open) => {
          if (!open) setGuide(null);
        }}
      >
        <DialogContent className="sm:max-w-2xl">
          {guide ? (
            <>
              <DialogHeader>
                <DialogTitle>
                  A guide to {guide.name} in {repository.name}
                </DialogTitle>
                <DialogDescription>
                  For someone about to start working there. Copy it out to
                  wherever your team keeps such things.
                </DialogDescription>
              </DialogHeader>
              <DialogBody>
                <GuideBody repository={repository} area={guide} />
              </DialogBody>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </Card>
  );
}
