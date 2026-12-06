import { ChevronDownIcon } from "lucide-react";

import type { AttentionPriority } from "@teamwise/contracts";
import {
  Badge,
  Card,
  cn,
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@teamwise/ui";

import { usePages } from "@/hooks/use-table";
import { TablePager } from "@/components/dashboard/table-pager";

import { AttentionRow } from "./attention-row";
import type { AttentionRow as Row } from "./attention-rows";
import { PRIORITY_META } from "./kind-meta";

/** The rows of the attention list, paged. */
export function AttentionList({
  rows,
  showProject,
}: {
  rows: Array<Row>;
  showProject: boolean;
}) {
  const pages = usePages(rows, 20, "attention");
  return (
    <Card className="@container/attention gap-0 py-0">
      <ul className="divide-y">
        {pages.visible.map((row) => (
          <AttentionRow key={row.subject} row={row} showProject={showProject} />
        ))}
      </ul>
      <TablePager pages={pages} noun="items" per="Items per page" />
    </Card>
  );
}

/**
 * One priority of the attention list: its name, how many rows it holds, the
 * rule that put them there, and the rows. It folds away, so what can wait
 * need not be looked at.
 */
export function AttentionLane({
  priority,
  rows,
  showProject,
  open,
  onOpenChange,
}: {
  priority: AttentionPriority;
  rows: Array<Row>;
  showProject: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const meta = PRIORITY_META[priority];
  const heading = (
    <>
      <span className="flex items-center gap-2">
        {rows.length > 0 ? (
          <ChevronDownIcon
            aria-hidden
            className="text-muted-foreground size-4 shrink-0 -rotate-90 transition-transform duration-200 group-data-[panel-open]:rotate-0"
          />
        ) : null}
        <span className="text-heading text-base font-semibold">
          {meta.label}
        </span>
        <Badge variant={rows.length > 0 ? meta.badge : "secondary"}>
          {rows.length}
          <span className="sr-only"> items</span>
        </Badge>
      </span>
      <span className="text-muted-foreground text-sm font-normal">
        {rows.length > 0 ? meta.rule : meta.none}
      </span>
    </>
  );
  const line = "flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 py-1";

  if (rows.length === 0) {
    return (
      <section>
        <h2 className={line}>{heading}</h2>
      </section>
    );
  }
  return (
    <Collapsible open={open} onOpenChange={onOpenChange} render={<section />}>
      <h2 className="flex">
        <CollapsibleTrigger
          className={cn(
            line,
            "group focus-visible:focus-ring rounded-sm text-start outline-none"
          )}
        >
          {heading}
        </CollapsibleTrigger>
      </h2>
      <CollapsibleContent>
        <div className="pt-3">
          <AttentionList rows={rows} showProject={showProject} />
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}
