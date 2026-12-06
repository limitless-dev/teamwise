import { Fragment, useMemo, useState } from "react";
import {
  ArrowRightLeftIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  ClipboardCopyIcon,
  CornerDownRightIcon,
  ExternalLinkIcon,
  FlaskConicalIcon,
  FolderInputIcon,
  LinkIcon,
  ListChecksIcon,
  MessageSquareIcon,
  UserRoundIcon,
  XIcon,
} from "lucide-react";
import { toast } from "sonner";

import type { SprintIssue } from "@teamwise/contracts";
import {
  Avatar,
  Button,
  Checkbox,
  cn,
  Table,
  TableBody,
  TableCell,
  TableFilterHead,
  TableHead,
  TableHeader,
  TableRow,
  TableSortHead,
} from "@teamwise/ui";

import { formatDate, plural, timeAgo } from "@/lib/format";
import {
  byMaybe,
  byText,
  useFilters,
  usePages,
  useSort,
  type Facet,
  type TableFilters,
} from "@/hooks/use-table";
import {
  BulkIssueDialog,
  type BulkAction,
} from "@/components/actions/bulk-issue-actions";
import { IssueActionsMenu } from "@/components/actions/issue-actions";
import {
  ExternalLink,
  IssueStatus,
  Person,
} from "@/components/dashboard/markers";
import {
  ColumnFilter,
  FilterResults,
} from "@/components/dashboard/table-filters";
import { TablePager } from "@/components/dashboard/table-pager";

import {
  BlockedMarker,
  StalledMarker,
  UnassignedMarker,
} from "./issue-markers";
import {
  formatPoints,
  isOpen,
  isOverdue,
  issueLine,
  jiraListUrl,
  nestIssues,
  sortIssues,
  type IssueFamily,
  type MoveTarget,
} from "./sprint-helpers";
import { useSprintsJira } from "./sprints-context";

/** Rows on one page until the lead picks another size. */
const PAGE_SIZE = 10;

const UNASSIGNED = "Unassigned";
const holder = (issue: SprintIssue) =>
  issue.assignee?.displayName ?? UNASSIGNED;

/** What a column of issues can be filtered by. */
const FACETS = {
  type: { label: "Type", of: ({ issue }) => issue.type },
  status: { label: "Status", of: ({ issue }) => issue.status },
  assignee: {
    label: "Assignee",
    // Whoever holds the issue or an open Sub-task of it: a story split
    // between people is found under each of them, and under "Unassigned"
    // while part of it is nobody's.
    of: ({ issue, subtasks }) => [
      holder(issue),
      ...subtasks.filter(isOpen).map(holder),
    ],
    none: UNASSIGNED,
  },
  qa: {
    label: "QA",
    of: ({ issue }) => issue.qa?.displayName,
    none: "No QA",
  },
  points: {
    label: "Points",
    of: ({ issue }) =>
      issue.points === null ? null : formatPoints(issue.points),
    none: "No points",
    // The heaviest work first: that is what a lead looks for here.
    sort: (a, b) => Number(b) - Number(a),
    chip: (value) =>
      value === "No points"
        ? value
        : `${value} ${value === "1" ? "point" : "points"}`,
  },
  flags: {
    label: "Flags",
    of: ({ issue }) => [
      ...(issue.blocked && isOpen(issue) ? ["Blocked"] : []),
      ...(issue.stalled ? ["Stalled"] : []),
    ],
    order: ["Blocked", "Stalled"],
  },
  due: {
    label: "Due",
    of: ({ issue }) =>
      issue.dueDate === null
        ? null
        : isOverdue(issue)
          ? "Overdue"
          : "Not yet due",
    none: "No due date",
    order: ["Overdue", "Not yet due"],
  },
} satisfies Record<string, Facet<IssueFamily>>;

type Column = keyof typeof FACETS;

/**
 * What a lead looks for when going over a sprint or a Backlog, each one
 * click away: the same filters as the column headings, picked for them.
 */
const REVIEW: Array<{ label: string; column: Column; value: string }> = [
  { label: "Unassigned", column: "assignee", value: UNASSIGNED },
  { label: "No estimate", column: "points", value: "No points" },
  { label: "Blocked", column: "flags", value: "Blocked" },
  { label: "Stalled", column: "flags", value: "Stalled" },
  { label: "Overdue", column: "due", value: "Overdue" },
  { label: "No QA", column: "qa", value: "No QA" },
];

function ReviewShortcuts({ filters }: { filters: TableFilters<Column> }) {
  const shortcuts = REVIEW.flatMap((shortcut) => {
    const group = filters.group(shortcut.column);
    const count = group?.options.find(
      (option) => option.value === shortcut.value
    )?.count;
    return group && count
      ? [{ ...shortcut, count, on: group.selected.includes(shortcut.value) }]
      : [];
  });
  if (shortcuts.length === 0) return null;
  return (
    <div
      role="group"
      aria-label="Filters for a review"
      className="flex flex-wrap items-center gap-2"
    >
      <span className="text-muted-foreground text-xs">Look at</span>
      {shortcuts.map(({ label, column, value, count, on }) => (
        <Button
          key={label}
          size="xs"
          variant={on ? "secondary" : "outline"}
          aria-pressed={on}
          onClick={() => {
            if (on) filters.remove(column, value);
            else filters.apply({ [column]: [value] });
          }}
        >
          {label}
          <span className="tabular-nums opacity-70">{count}</span>
        </Button>
      ))}
    </div>
  );
}

/** What can be done with the ticked issues, shown while any are ticked. */
function SelectionBar({
  chosen,
  subtasks,
  canMove,
  hasQa,
  onAction,
  onClear,
}: {
  chosen: Array<SprintIssue>;
  /** How many open Sub-tasks the ticked issues have between them. */
  subtasks: number;
  canMove: boolean;
  hasQa: boolean;
  onAction: (action: BulkAction) => void;
  onClear: () => void;
}) {
  const list = jiraListUrl(chosen);
  const action = (name: BulkAction, label: string, icon: React.ReactNode) => (
    <Button
      size="sm"
      variant="outline"
      onClick={() => {
        onAction(name);
      }}
    >
      {icon}
      {label}
    </Button>
  );
  return (
    <div
      role="toolbar"
      aria-label="Change the selected issues"
      className="bg-muted/50 flex flex-wrap items-center gap-2 border-b px-(--card-spacing) py-2"
    >
      <span className="me-1 text-sm font-medium tabular-nums">
        {chosen.length} selected
      </span>
      {action("assign", "Assign", <UserRoundIcon data-icon="inline-start" />)}
      {hasQa
        ? action(
            "assign_qa",
            "Set QA",
            <FlaskConicalIcon data-icon="inline-start" />
          )
        : null}
      {subtasks > 0
        ? action(
            "assign_subtasks",
            "Assign Sub-tasks",
            <ListChecksIcon data-icon="inline-start" />
          )
        : null}
      {action(
        "status",
        "Change status",
        <ArrowRightLeftIcon data-icon="inline-start" />
      )}
      {canMove
        ? action("move", "Move", <FolderInputIcon data-icon="inline-start" />)
        : null}
      {action(
        "comment",
        "Comment",
        <MessageSquareIcon data-icon="inline-start" />
      )}
      <Button
        size="sm"
        variant="ghost"
        onClick={() => {
          void navigator.clipboard
            .writeText(chosen.map(issueLine).join("\n"))
            .then(
              () => toast.success(`${plural(chosen.length, "issue")} copied`),
              () => toast.error("The browser did not allow copying")
            );
        }}
      >
        <ClipboardCopyIcon data-icon="inline-start" />
        Copy
      </Button>
      {list ? (
        <Button
          size="sm"
          variant="ghost"
          render={<a href={list} target="_blank" rel="noreferrer" />}
        >
          <ExternalLinkIcon data-icon="inline-start" />
          Open in Jira
        </Button>
      ) : null}
      <Button size="sm" variant="ghost" className="ms-auto" onClick={onClear}>
        <XIcon data-icon="inline-start" />
        Clear
      </Button>
    </div>
  );
}

/** "Story", small, under the key it belongs to. */
function TypeLine({
  issue,
  className,
}: {
  issue: SprintIssue;
  className?: string;
}) {
  if (!issue.type) return null;
  return (
    <span className={cn("text-muted-foreground block text-xs", className)}>
      {issue.type}
    </span>
  );
}

/** "2 of 3 Sub-tasks done · 1 link": what opening the row would show. */
function familySummary({ issue, subtasks }: IssueFamily): string {
  const done = subtasks.filter((subtask) => !isOpen(subtask)).length;
  return [
    subtasks.length > 0
      ? `${done} of ${plural(subtasks.length, "Sub-task")} done`
      : null,
    issue.links.length > 0 ? plural(issue.links.length, "link") : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

/**
 * The issues of a sprint, of a Backlog, or of a board without sprints. Each
 * row opens onto its Sub-tasks and linked issues, and rows can be ticked to
 * change several at once.
 */
export function IssueTable({
  issues,
  label,
  order = "attention",
  moveTargets = [],
}: {
  issues: Array<SprintIssue>;
  /** Names the table for screen readers, e.g. "Issues in Atlas Sprint 42". */
  label: string;
  /**
   * "attention" puts open work that needs the lead first. "given" keeps the
   * order the issues came in, which for a Backlog is its ranking.
   */
  order?: "attention" | "given";
  /** Where these issues can be moved to. None: they cannot be moved. */
  moveTargets?: Array<MoveTarget>;
}) {
  const { qaField } = useSprintsJira();
  const families = useMemo(() => {
    const nested = nestIssues(issues);
    if (order === "given") return nested;
    const rank = new Map(
      sortIssues(nested.map((family) => family.issue)).map(
        (issue, index) => [issue.key, index] as const
      )
    );
    return [...nested].sort(
      (a, b) => rank.get(a.issue.key)! - rank.get(b.issue.key)!
    );
  }, [issues, order]);

  const filters = useFilters(families, FACETS);
  const { sorted, head } = useSort(filters.filtered, {
    key: (a, b) => byText(a.issue.key, b.issue.key),
    status: (a, b) => byText(a.issue.status, b.issue.status),
    assignee: (a, b) =>
      byMaybe(
        a.issue.assignee?.displayName,
        b.issue.assignee?.displayName,
        byText
      ),
    points: (a, b) => byMaybe(a.issue.points, b.issue.points, (x, y) => x - y),
    due: (a, b) => byMaybe(a.issue.dueDate, b.issue.dueDate, byText),
  });
  // A column nobody has anything in is left out, so the rest get the room.
  const tops = families.map((family) => family.issue);
  const hasQa = qaField !== null;
  const hasPoints = tops.some((issue) => issue.points !== null);
  const hasFlags = issues.some(
    (issue) => issue.stalled || (issue.blocked && isOpen(issue))
  );
  const hasDue = issues.some((issue) => issue.dueDate !== null);

  const pages = usePages(sorted, PAGE_SIZE, "issues");
  const columns =
    6 +
    (hasQa ? 1 : 0) +
    (hasPoints ? 1 : 0) +
    (hasFlags ? 1 : 0) +
    (hasDue ? 1 : 0);

  // Ticked issues, by key. A key that a refresh took away is simply not
  // found again, so the selection never names an issue that is not shown.
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const [toggled, setToggled] = useState<ReadonlySet<string>>(new Set());
  const [bulk, setBulk] = useState<{
    action: BulkAction;
    families: Array<IssueFamily>;
  } | null>(null);

  const flip = (set: ReadonlySet<string>, key: string, on?: boolean) => {
    const next = new Set(set);
    if (on ?? !set.has(key)) next.add(key);
    else next.delete(key);
    return next;
  };

  const byKey = new Map(families.map((family) => [family.issue.key, family]));
  const chosen = issues.filter((issue) => ticked.has(issue.key));
  const chosenFamilies = chosen.map(
    (issue) => byKey.get(issue.key) ?? { issue, subtasks: [] }
  );
  const shownKeys = sorted.map((family) => family.issue.key);
  const allTicked =
    shownKeys.length > 0 && shownKeys.every((key) => ticked.has(key));
  const someTicked = shownKeys.some((key) => ticked.has(key));

  // A row found through someone's Sub-task opens by itself, so the reason
  // it is listed can be seen. The chevron then closes it.
  const wanted = filters.group("assignee")?.selected ?? [];
  const opensItself = (family: IssueFamily) =>
    wanted.length > 0 &&
    !wanted.includes(holder(family.issue)) &&
    family.subtasks.length > 0;
  const isExpanded = (family: IssueFamily) =>
    toggled.has(family.issue.key) !== opensItself(family);

  const one = (action: BulkAction, family: IssueFamily) => () => {
    setBulk({ action, families: [family] });
  };

  const cells = (issue: SprintIssue) => {
    const done = !isOpen(issue);
    const overdue = isOverdue(issue);
    return (
      <>
        <TableCell>
          <IssueStatus status={issue.status} category={issue.statusCategory} />
        </TableCell>
        <TableCell className="max-w-44 whitespace-normal">
          {issue.assignee ? (
            <Person name={issue.assignee.displayName} />
          ) : (
            <UnassignedMarker />
          )}
        </TableCell>
        {hasQa ? (
          <TableCell>
            {issue.qa ? (
              <span title={issue.qa.displayName}>
                <Avatar name={issue.qa.displayName} size="xs" />
                <span className="sr-only">{issue.qa.displayName}</span>
              </span>
            ) : (
              <span className="text-muted-foreground">
                <span aria-hidden>·</span>
                <span className="sr-only">No QA</span>
              </span>
            )}
          </TableCell>
        ) : null}
        {hasPoints ? (
          <TableCell className="text-end tabular-nums">
            {issue.points === null ? (
              <span className="text-muted-foreground">
                <span aria-hidden>·</span>
                <span className="sr-only">No points</span>
              </span>
            ) : (
              formatPoints(issue.points)
            )}
          </TableCell>
        ) : null}
        {hasFlags ? (
          <TableCell>
            <span className="flex flex-col items-start gap-1">
              {issue.blocked && !done ? <BlockedMarker /> : null}
              {issue.stalled ? (
                <StalledMarker
                  detail={
                    issue.statusChangedAt
                      ? `Status last changed ${timeAgo(issue.statusChangedAt)}`
                      : null
                  }
                />
              ) : null}
            </span>
          </TableCell>
        ) : null}
        {hasDue ? (
          <TableCell className="text-xs">
            {issue.dueDate ? (
              <span
                className={cn(
                  overdue ? "text-warning font-medium" : "text-muted-foreground"
                )}
              >
                {formatDate(issue.dueDate)}
                {overdue ? " (overdue)" : ""}
              </span>
            ) : null}
          </TableCell>
        ) : null}
      </>
    );
  };

  const tick = (issue: SprintIssue) => (
    <Checkbox
      size="sm"
      aria-label={`Select ${issue.key}`}
      checked={ticked.has(issue.key)}
      onCheckedChange={(checked) => {
        setTicked((current) => flip(current, issue.key, checked));
      }}
    />
  );

  return (
    // One box, so a card that spaces its children leaves these together.
    <div>
      {chosen.length > 0 ? (
        <SelectionBar
          chosen={chosen}
          subtasks={
            chosenFamilies.flatMap((family) => family.subtasks.filter(isOpen))
              .length
          }
          canMove={
            moveTargets.length > 0 &&
            chosen.some((issue) => issue.parentKey === null)
          }
          hasQa={hasQa}
          onAction={(action) => {
            setBulk({ action, families: chosenFamilies });
          }}
          onClear={() => {
            setTicked(new Set());
          }}
        />
      ) : (
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b px-(--card-spacing) py-2 empty:hidden">
          <ReviewShortcuts filters={filters} />
        </div>
      )}
      <FilterResults
        filters={filters}
        shown={sorted.length}
        total={families.length}
        noun="issues"
        size="default"
        className="border-b px-(--card-spacing) py-3"
      />
      <Table aria-label={label}>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className="w-0 ps-(--card-spacing)">
              <Checkbox
                size="sm"
                aria-label={
                  filters.active.length > 0
                    ? "Select every issue the filters leave"
                    : "Select every issue"
                }
                checked={allTicked}
                indeterminate={someTicked && !allTicked}
                onCheckedChange={(checked) => {
                  setTicked((current) => {
                    const next = new Set(current);
                    for (const key of shownKeys) {
                      if (checked) next.add(key);
                      else next.delete(key);
                    }
                    return next;
                  });
                }}
              />
            </TableHead>
            {/* The type sits under the key, so its filter is offered here. */}
            <TableSortHead
              {...head("key")}
              filter={<ColumnFilter filters={filters} column="type" />}
            >
              Issue
            </TableSortHead>
            <TableHead>Summary</TableHead>
            <TableSortHead
              {...head("status")}
              filter={<ColumnFilter filters={filters} column="status" />}
            >
              Status
            </TableSortHead>
            <TableSortHead
              {...head("assignee")}
              filter={<ColumnFilter filters={filters} column="assignee" />}
            >
              Assignee
            </TableSortHead>
            {hasQa ? (
              <TableFilterHead
                filter={<ColumnFilter filters={filters} column="qa" />}
              >
                {qaField}
              </TableFilterHead>
            ) : null}
            {hasPoints ? (
              <TableSortHead
                className="text-end"
                {...head("points")}
                filter={<ColumnFilter filters={filters} column="points" />}
              >
                Points
              </TableSortHead>
            ) : null}
            {hasFlags ? (
              <TableFilterHead
                filter={<ColumnFilter filters={filters} column="flags" />}
              >
                Flags
              </TableFilterHead>
            ) : null}
            {hasDue ? (
              <TableSortHead
                {...head("due")}
                filter={<ColumnFilter filters={filters} column="due" />}
              >
                Due
              </TableSortHead>
            ) : null}
            <TableHead className="pe-(--card-spacing)">
              <span className="sr-only">Actions</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {sorted.length === 0 ? (
            <TableRow className="hover:bg-transparent">
              <TableCell
                colSpan={columns}
                className="text-muted-foreground px-(--card-spacing) py-4"
              >
                No issue here has all of these filters.
              </TableCell>
            </TableRow>
          ) : null}
          {pages.visible.map((family) => {
            const { issue, subtasks } = family;
            const inside = familySummary(family);
            const expanded = inside !== "" && isExpanded(family);
            return (
              <Fragment key={issue.key}>
                <TableRow
                  data-state={ticked.has(issue.key) ? "selected" : null}
                >
                  <TableCell className="ps-(--card-spacing)">
                    {tick(issue)}
                  </TableCell>
                  <TableCell>
                    <ExternalLink
                      href={issue.url}
                      className="font-mono text-xs"
                    >
                      {issue.key}
                    </ExternalLink>
                    <TypeLine issue={issue} />
                  </TableCell>
                  <TableCell
                    className={cn(
                      "min-w-48 text-pretty whitespace-normal",
                      !isOpen(issue) && "text-muted-foreground"
                    )}
                  >
                    {issue.summary}
                    {inside ? (
                      <button
                        type="button"
                        aria-expanded={expanded}
                        className="text-muted-foreground hover:text-foreground focus-visible:focus-ring -ms-1 mt-0.5 flex items-center gap-0.5 rounded-sm text-xs outline-none"
                        onClick={() => {
                          setToggled((current) => flip(current, issue.key));
                        }}
                      >
                        {expanded ? (
                          <ChevronDownIcon aria-hidden className="size-4" />
                        ) : (
                          <ChevronRightIcon aria-hidden className="size-4" />
                        )}
                        {inside}
                      </button>
                    ) : null}
                  </TableCell>
                  {cells(issue)}
                  <TableCell className="pe-(--card-spacing) text-end">
                    <IssueActionsMenu
                      issueKey={issue.key}
                      url={issue.url}
                      more={[
                        ...(hasQa
                          ? [
                              {
                                label: "Set QA",
                                icon: <FlaskConicalIcon />,
                                onSelect: one("assign_qa", family),
                              },
                            ]
                          : []),
                        ...(subtasks.some(isOpen)
                          ? [
                              {
                                label: "Assign its Sub-tasks",
                                icon: <ListChecksIcon />,
                                onSelect: one("assign_subtasks", family),
                              },
                            ]
                          : []),
                        ...(moveTargets.length > 0 && issue.parentKey === null
                          ? [
                              {
                                label: "Move",
                                icon: <FolderInputIcon />,
                                onSelect: one("move", family),
                              },
                            ]
                          : []),
                      ]}
                    />
                  </TableCell>
                </TableRow>
                {expanded
                  ? subtasks.map((subtask) => (
                      <TableRow
                        key={subtask.key}
                        className="bg-muted/30"
                        data-state={ticked.has(subtask.key) ? "selected" : null}
                      >
                        <TableCell className="ps-(--card-spacing)">
                          {tick(subtask)}
                        </TableCell>
                        <TableCell>
                          <span className="flex items-center gap-1">
                            <CornerDownRightIcon
                              aria-hidden
                              className="text-muted-foreground size-3.5 shrink-0"
                            />
                            <ExternalLink
                              href={subtask.url}
                              className="font-mono text-xs"
                            >
                              {subtask.key}
                            </ExternalLink>
                          </span>
                          <TypeLine issue={subtask} className="ps-[1.125rem]" />
                        </TableCell>
                        <TableCell
                          className={cn(
                            "min-w-48 text-pretty whitespace-normal",
                            !isOpen(subtask) && "text-muted-foreground"
                          )}
                        >
                          {subtask.summary}
                        </TableCell>
                        {cells(subtask)}
                        <TableCell className="pe-(--card-spacing) text-end">
                          <IssueActionsMenu
                            issueKey={subtask.key}
                            url={subtask.url}
                          />
                        </TableCell>
                      </TableRow>
                    ))
                  : null}
                {expanded && issue.links.length > 0 ? (
                  <TableRow className="bg-muted/30 hover:bg-muted/30">
                    <TableCell />
                    <TableCell
                      colSpan={columns - 1}
                      className="pe-(--card-spacing) whitespace-normal"
                    >
                      <ul
                        aria-label={`Issues linked to ${issue.key}`}
                        className="flex flex-col gap-1 text-sm"
                      >
                        {issue.links.map((link) => (
                          <li
                            key={`${link.relation}:${link.key}`}
                            className="flex flex-wrap items-center gap-x-2 gap-y-0.5"
                          >
                            <LinkIcon
                              aria-hidden
                              className="text-muted-foreground size-3.5 shrink-0"
                            />
                            <span className="text-muted-foreground">
                              {link.relation}
                            </span>
                            <ExternalLink
                              href={link.url}
                              className="font-mono text-xs"
                            >
                              {link.key}
                            </ExternalLink>
                            <span
                              className={cn(
                                link.statusCategory === "done" &&
                                  "text-muted-foreground"
                              )}
                            >
                              {link.summary}
                            </span>
                            {link.status ? (
                              <IssueStatus
                                status={link.status}
                                category={link.statusCategory}
                              />
                            ) : null}
                          </li>
                        ))}
                      </ul>
                    </TableCell>
                  </TableRow>
                ) : null}
              </Fragment>
            );
          })}
        </TableBody>
      </Table>
      <TablePager pages={pages} noun="issues" />
      <BulkIssueDialog
        action={bulk?.action ?? null}
        families={bulk?.families ?? []}
        moveTargets={moveTargets}
        qaField={qaField}
        onClose={(changed) => {
          setBulk(null);
          // What was ticked has been dealt with.
          if (changed) setTicked(new Set());
        }}
      />
    </div>
  );
}
