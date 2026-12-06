"use client";

import * as React from "react";
import { Popover as PopoverPrimitive } from "@base-ui/react/popover";
import {
  CheckIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  FunnelIcon,
  XIcon,
} from "lucide-react";

import { Button } from "@teamwise/ui/components/button";
import { Checkbox } from "@teamwise/ui/components/checkbox";
import { Chip } from "@teamwise/ui/components/chip";
import { SearchBox } from "@teamwise/ui/components/search-box";
import { cn } from "@teamwise/ui/lib/utils";

/**
 * DGA Filtration: a Filter button that opens a panel of filter groups, with
 * Apply and Clear under them, and a row of chips for the filters that are
 * on. The parts hold no state of their own: the screen keeps what is
 * applied, and the panel's content keeps the draft until Apply.
 *
 *   <Filtration>
 *     <FiltrationTrigger />
 *     <FiltrationContent>
 *       <FiltrationList>
 *         <FiltrationCheckboxGroup label="Status" ... />
 *       </FiltrationList>
 *       <FiltrationActions count={2} onApply={...} onClear={...} />
 *     </FiltrationContent>
 *   </Filtration>
 */
function Filtration(props: PopoverPrimitive.Root.Props) {
  return <PopoverPrimitive.Root data-slot="filtration" {...props} />;
}

/** The black menu button: a funnel, a label, and a chevron that flips. */
function FiltrationTrigger({
  className,
  size = "default",
  children = "Filter",
  ...props
}: Omit<PopoverPrimitive.Trigger.Props, "render"> & {
  /** DGA's is 40px; `sm` is 32px, for a toolbar of small controls. */
  size?: "sm" | "default";
}) {
  return (
    <PopoverPrimitive.Trigger
      data-slot="filtration-trigger"
      render={
        <Button
          variant="neutral"
          size={size}
          className={cn("[&_svg]:transition-transform", className)}
        />
      }
      {...props}
    >
      <FunnelIcon aria-hidden className={size === "sm" ? "size-4" : "size-5"} />
      {children}
      <ChevronDownIcon
        aria-hidden
        className={cn(
          "group-aria-expanded/button:rotate-180",
          size === "sm" ? "size-4" : "size-5"
        )}
      />
    </PopoverPrimitive.Trigger>
  );
}

/**
 * The panel: DGA's 320px card with a hairline border. It never grows taller
 * than the room under its trigger; the list inside scrolls and the actions
 * stay in view.
 */
function FiltrationContent({
  className,
  align = "end",
  alignOffset = 0,
  side = "bottom",
  sideOffset = 8,
  ...props
}: PopoverPrimitive.Popup.Props &
  Pick<
    PopoverPrimitive.Positioner.Props,
    "align" | "alignOffset" | "side" | "sideOffset"
  >) {
  return (
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Positioner
        align={align}
        alignOffset={alignOffset}
        side={side}
        sideOffset={sideOffset}
        collisionPadding={8}
        className="isolate z-50"
      >
        <PopoverPrimitive.Popup
          data-slot="filtration-content"
          className={cn(
            "bg-popover text-popover-foreground border-border data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0 flex max-h-[min(var(--available-height),40rem)] w-80 max-w-[calc(100vw-1rem)] origin-(--transform-origin) flex-col overflow-hidden rounded-sm border text-sm shadow-xl outline-hidden duration-100",
            className
          )}
          {...props}
        />
      </PopoverPrimitive.Positioner>
    </PopoverPrimitive.Portal>
  );
}

/** The scrolling stack of groups, a divider between each two. */
function FiltrationList({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="filtration-list"
      className={cn(
        "flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain",
        className
      )}
      {...props}
    />
  );
}

/** One filter: its name, how many of its options are chosen, its controls. */
function FiltrationGroup({
  className,
  label,
  selected = 0,
  children,
  ...props
}: Omit<React.ComponentProps<"div">, "children"> & {
  label: React.ReactNode;
  /** Shown after the label as "(2 selections)". */
  selected?: number;
  children: React.ReactNode;
}) {
  const id = React.useId();
  return (
    <div
      role="group"
      aria-labelledby={id}
      data-slot="filtration-group"
      // DGA sets a 304px divider between groups with 8px above and below it.
      className={cn(
        "not-first:before:bg-border relative flex flex-col gap-4 px-2 py-4 not-first:mt-[17px] not-first:before:absolute not-first:before:inset-x-2 not-first:before:-top-[9px] not-first:before:h-px",
        className
      )}
      {...props}
    >
      <div id={id} className="text-foreground text-sm font-semibold">
        {label}
        {selected > 0 ? (
          <span className="text-muted-foreground font-normal">
            {" "}
            ({selected} {selected === 1 ? "selection" : "selections"})
          </span>
        ) : null}
      </div>
      {children}
    </div>
  );
}

interface FiltrationOption {
  value: string;
  /** Defaults to the value. Search matches against it. */
  label?: string;
  /** How many rows the option would keep, shown after the label. */
  count?: number;
}

const labelOf = (option: FiltrationOption) => option.label ?? option.value;

/**
 * DGA's multi select checkbox filter: tick any number of options. A long
 * list gets a search box and folds what is past `collapseAfter` behind
 * "Show n more"; an option that is ticked is never folded away.
 */
function FiltrationCheckboxGroup({
  label,
  options,
  value,
  onValueChange,
  searchable = false,
  collapseAfter = 6,
  className,
}: {
  label: React.ReactNode;
  options: Array<FiltrationOption>;
  value: Array<string>;
  onValueChange: (value: Array<string>) => void;
  searchable?: boolean;
  collapseAfter?: number;
  className?: string;
}) {
  const [query, setQuery] = React.useState("");
  const [expanded, setExpanded] = React.useState(false);
  const needle = query.trim().toLowerCase();
  const matching = needle
    ? options.filter((option) => labelOf(option).toLowerCase().includes(needle))
    : options;
  // Searching shows every match; folding only shortens the untouched list.
  const folded =
    !needle && !expanded && matching.length > collapseAfter + 1
      ? matching.filter(
          (option, index) =>
            index < collapseAfter || value.includes(option.value)
        )
      : matching;
  const hidden = matching.length - folded.length;
  const foldable = !needle && options.length > collapseAfter + 1;

  return (
    <FiltrationGroup
      label={label}
      selected={value.length}
      className={className}
    >
      {searchable ? (
        <SearchBox
          aria-label="Search the options"
          placeholder="Search"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
          }}
          onClear={() => {
            setQuery("");
          }}
        />
      ) : null}
      {folded.length === 0 ? (
        <p className="text-muted-foreground p-2">No option matches.</p>
      ) : (
        <div className="flex flex-col gap-3">
          {folded.map((option) => (
            <label
              key={option.value}
              data-slot="filtration-option"
              className="hover:bg-accent flex cursor-pointer items-center gap-2 rounded-sm p-2"
            >
              <Checkbox
                size="sm"
                variant="neutral"
                checked={value.includes(option.value)}
                onCheckedChange={(checked) => {
                  onValueChange(
                    checked
                      ? [...value, option.value]
                      : value.filter((chosen) => chosen !== option.value)
                  );
                }}
              />
              <span className="min-w-0 flex-1 wrap-anywhere">
                {labelOf(option)}
                {option.count === undefined ? null : (
                  <span className="text-muted-foreground tabular-nums">
                    {" "}
                    ({option.count})
                  </span>
                )}
              </span>
            </label>
          ))}
        </div>
      )}
      {foldable ? (
        <Button
          variant="ghost"
          size="sm"
          className="self-start"
          aria-expanded={expanded}
          onClick={() => {
            setExpanded(!expanded);
          }}
        >
          {expanded ? "Show less" : `Show ${hidden} more`}
          {expanded ? (
            <ChevronUpIcon data-icon="inline-end" />
          ) : (
            <ChevronDownIcon data-icon="inline-end" />
          )}
        </Button>
      ) : null}
    </FiltrationGroup>
  );
}

/**
 * DGA's single select filter: one option at a time, marked with a tick.
 * Pressing the chosen option again lets go of it.
 */
function FiltrationSelectGroup({
  label,
  options,
  value,
  onValueChange,
  className,
}: {
  label: React.ReactNode;
  options: Array<FiltrationOption>;
  value: string | null;
  onValueChange: (value: string | null) => void;
  className?: string;
}) {
  return (
    <FiltrationGroup
      label={label}
      selected={value === null ? 0 : 1}
      className={className}
    >
      <div className="flex flex-col gap-3">
        {options.map((option) => {
          const chosen = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              data-slot="filtration-option"
              aria-pressed={chosen}
              className="hover:bg-accent focus-visible:focus-ring-inset flex items-center gap-2 rounded-sm p-2 text-start outline-none"
              onClick={() => {
                onValueChange(chosen ? null : option.value);
              }}
            >
              <span className="min-w-0 flex-1 wrap-anywhere">
                {labelOf(option)}
                {option.count === undefined ? null : (
                  <span className="text-muted-foreground tabular-nums">
                    {" "}
                    ({option.count})
                  </span>
                )}
              </span>
              {chosen ? (
                <CheckIcon aria-hidden className="size-5 shrink-0" />
              ) : null}
            </button>
          );
        })}
      </div>
    </FiltrationGroup>
  );
}

/** Apply and Clear, pinned under the list. `count` is what Apply would set. */
function FiltrationActions({
  className,
  count,
  onApply,
  onClear,
  applyLabel = "Apply Filters",
  clearLabel = "Clear Filter",
  ...props
}: React.ComponentProps<"div"> & {
  count?: number;
  onApply: () => void;
  onClear: () => void;
  applyLabel?: string;
  clearLabel?: string;
}) {
  return (
    <div
      data-slot="filtration-actions"
      className={cn(
        "flex shrink-0 items-start justify-between gap-2 border-t p-2",
        className
      )}
      {...props}
    >
      <Button onClick={onApply}>
        {applyLabel}
        {count ? ` (${count})` : ""}
      </Button>
      <Button variant="secondary" onClick={onClear}>
        {clearLabel}
      </Button>
    </div>
  );
}

/** The row of chips for the filters that are on. */
function FiltrationResults({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="filtration-results"
      className={cn("flex flex-wrap items-center gap-2", className)}
      {...props}
    />
  );
}

/** One filter that is on. Pressing it takes the filter off. */
function FiltrationChip({
  children,
  onRemove,
  size = "lg",
  ...props
}: Omit<React.ComponentProps<typeof Chip>, "selected" | "onClick"> & {
  onRemove: () => void;
}) {
  return (
    <Chip selected size={size} onClick={onRemove} {...props}>
      {children}
      <XIcon aria-hidden />
      <span className="sr-only">, remove this filter</span>
    </Chip>
  );
}

export {
  Filtration,
  FiltrationActions,
  FiltrationCheckboxGroup,
  FiltrationChip,
  FiltrationContent,
  FiltrationGroup,
  FiltrationList,
  FiltrationResults,
  FiltrationSelectGroup,
  FiltrationTrigger,
};
export type { FiltrationOption };
