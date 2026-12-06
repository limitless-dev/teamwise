import { useState } from "react";

import {
  Button,
  cn,
  Filtration,
  FiltrationActions,
  FiltrationCheckboxGroup,
  FiltrationChip,
  FiltrationContent,
  FiltrationList,
  FiltrationResults,
  FiltrationTrigger,
  TableFilterButton,
} from "@teamwise/ui";

import type { FilterGroup, TableFilters } from "@/hooks/use-table";

/**
 * A list this long gets a search box over its options and folds what is past
 * the first few. A shorter one shows whole: folding away two options costs a
 * press and saves nothing.
 */
const SEARCH_FROM = 9;

type Draft<Key extends string> = Partial<Record<Key, Array<string>>>;

/** What each of the groups would be set to. */
function draftOf<Key extends string>(
  groups: Array<FilterGroup<Key>>,
  pick: (group: FilterGroup<Key>) => Array<string>
): Draft<Key> {
  const draft: Draft<Key> = {};
  for (const group of groups) draft[group.key] = pick(group);
  return draft;
}

/**
 * The inside of a filter panel. It mounts fresh each time the panel opens,
 * so what is ticked starts from the filters that are on, and nothing changes
 * in the table until Apply.
 */
function FilterPanel<Key extends string>({
  filters,
  groups,
  onDone,
}: {
  filters: TableFilters<Key>;
  /** The filters this panel offers: all of the table's, or one column's. */
  groups: Array<FilterGroup<Key>>;
  onDone: () => void;
}) {
  const [draft, setDraft] = useState(() =>
    draftOf(groups, (group) => group.selected)
  );
  const ticked = (group: FilterGroup<Key>) => draft[group.key] ?? [];
  const count = groups.reduce((sum, group) => sum + ticked(group).length, 0);

  return (
    <>
      <FiltrationList>
        {groups.map((group) => (
          <FiltrationCheckboxGroup
            key={group.key}
            label={group.label}
            options={group.options}
            searchable={group.options.length >= SEARCH_FROM}
            collapseAfter={
              group.options.length >= SEARCH_FROM
                ? undefined
                : group.options.length
            }
            value={ticked(group)}
            onValueChange={(value) => {
              setDraft((current) => ({ ...current, [group.key]: value }));
            }}
          />
        ))}
      </FiltrationList>
      <FiltrationActions
        count={count}
        onApply={() => {
          filters.apply(draft);
          onDone();
        }}
        onClear={() => {
          const none = draftOf(groups, () => []);
          setDraft(none);
          filters.apply(none);
        }}
      />
    </>
  );
}

/** The Filter button of a table, with every filter of the table in its panel. */
export function TableFiltration<Key extends string>({
  filters,
  size,
  align,
}: {
  filters: TableFilters<Key>;
  size?: "sm" | "default";
  /** The side of the button the panel lines up with. The end, by default. */
  align?: "start" | "end";
}) {
  const [open, setOpen] = useState(false);
  if (filters.groups.length === 0) return null;
  return (
    <Filtration open={open} onOpenChange={setOpen}>
      <FiltrationTrigger size={size} />
      <FiltrationContent align={align}>
        <FilterPanel
          filters={filters}
          groups={filters.groups}
          onDone={() => {
            setOpen(false);
          }}
        />
      </FiltrationContent>
    </Filtration>
  );
}

/**
 * The filter button of one column's heading; give it to `TableSortHead` or
 * `TableFilterHead` as `filter`. Nothing shows while the column has nothing
 * to tell its rows apart.
 */
export function ColumnFilter<Key extends string>({
  filters,
  column,
}: {
  filters: TableFilters<Key>;
  column: Key;
}) {
  const [open, setOpen] = useState(false);
  const group = filters.group(column);
  if (!group) return null;
  const on = group.selected.length;
  return (
    <Filtration open={open} onOpenChange={setOpen}>
      <TableFilterButton
        active={on > 0}
        aria-label={
          on > 0
            ? `Filter by ${group.label}, ${on} chosen`
            : `Filter by ${group.label}`
        }
      />
      <FiltrationContent align="start">
        <FilterPanel
          filters={filters}
          groups={[group]}
          onDone={() => {
            setOpen(false);
          }}
        />
      </FiltrationContent>
    </Filtration>
  );
}

/**
 * The filters that are on, each a chip that takes it off, then how much of
 * the table is left and a way to take them all off. Nothing while no filter
 * is on.
 */
export function FilterResults<Key extends string>({
  filters,
  shown,
  total,
  noun,
  size = "lg",
  className,
}: {
  filters: TableFilters<Key>;
  /** Rows left after filtering, out of `total`. */
  shown: number;
  total: number;
  /** What a row is, in the plural: "Merge Requests". */
  noun: string;
  size?: "default" | "lg";
  className?: string;
}) {
  if (filters.active.length === 0) return null;
  return (
    <FiltrationResults className={cn("gap-x-2 gap-y-2", className)}>
      {filters.active.map(({ key, label, value, text }) => (
        <FiltrationChip
          key={`${key}:${value}`}
          size={size}
          title={`${label}: ${value}`}
          onRemove={() => {
            filters.remove(key, value);
          }}
        >
          {text}
        </FiltrationChip>
      ))}
      <Button
        variant="ghost"
        size={size === "lg" ? "sm" : "xs"}
        onClick={() => {
          filters.clear();
        }}
      >
        Clear filters
      </Button>
      <span className="text-muted-foreground ms-auto text-sm tabular-nums">
        {shown} of {total} {noun}
      </span>
    </FiltrationResults>
  );
}
