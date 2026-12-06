"use client";

import type * as React from "react";
import { Popover as PopoverPrimitive } from "@base-ui/react/popover";
import {
  ArrowDownIcon,
  ArrowUpDownIcon,
  ArrowUpIcon,
  FunnelIcon,
} from "lucide-react";

import { cn } from "@teamwise/ui/lib/utils";

function Table({ className, ...props }: React.ComponentProps<"table">) {
  return (
    <div
      data-slot="table-container"
      className="relative w-full overflow-x-auto"
    >
      <table
        data-slot="table"
        className={cn("w-full caption-bottom text-sm", className)}
        {...props}
      />
    </div>
  );
}

function TableHeader({ className, ...props }: React.ComponentProps<"thead">) {
  return (
    <thead
      data-slot="table-header"
      className={cn(
        "[&_tr]:bg-table-header [&_tr]:hover:bg-table-header [&_tr]:border-b",
        className
      )}
      {...props}
    />
  );
}

function TableBody({ className, ...props }: React.ComponentProps<"tbody">) {
  return (
    <tbody
      data-slot="table-body"
      className={cn("[&_tr:last-child]:border-0", className)}
      {...props}
    />
  );
}

function TableFooter({ className, ...props }: React.ComponentProps<"tfoot">) {
  return (
    <tfoot
      data-slot="table-footer"
      className={cn(
        "bg-table-header border-t font-medium [&>tr]:last:border-b-0",
        className
      )}
      {...props}
    />
  );
}

function TableRow({ className, ...props }: React.ComponentProps<"tr">) {
  return (
    <tr
      data-slot="table-row"
      className={cn(
        "hover:bg-table-row-hover has-aria-expanded:bg-table-row-hover data-[state=selected]:bg-primary-subtle border-b transition-colors",
        className
      )}
      {...props}
    />
  );
}

function TableHead({ className, ...props }: React.ComponentProps<"th">) {
  return (
    <th
      data-slot="table-head"
      className={cn(
        "text-table-header-foreground h-12 px-4 py-2 text-start align-middle text-xs font-medium whitespace-nowrap [&:has([role=checkbox])]:pe-0",
        className
      )}
      {...props}
    />
  );
}

// DGA's header controls, sort and filter alike: a 20px box that fills dark
// once it is in effect.
const HEAD_CONTROL = "grid size-5 shrink-0 place-items-center rounded-sm";
const HEAD_CONTROL_ON = "bg-foreground text-background";

/**
 * A column heading that sorts its column: the label and DGA's sort icon in
 * one button. `direction` is null while another column, or none, sorts.
 * `filter` takes the column's `TableFilterButton`, set after the sort.
 */
function TableSortHead({
  className,
  direction,
  onSort,
  filter,
  children,
  ...props
}: React.ComponentProps<"th"> & {
  direction: "asc" | "desc" | null;
  onSort: () => void;
  filter?: React.ReactNode;
}) {
  const Icon =
    direction === "asc"
      ? ArrowUpIcon
      : direction === "desc"
        ? ArrowDownIcon
        : ArrowUpDownIcon;
  return (
    <TableHead
      aria-sort={
        direction === "asc"
          ? "ascending"
          : direction === "desc"
            ? "descending"
            : "none"
      }
      className={className}
      {...props}
    >
      <span className="inline-flex items-center gap-2">
        <button
          type="button"
          data-slot="table-sort"
          className="group/sort focus-visible:focus-ring-inset -mx-1 inline-flex h-8 items-center gap-2 rounded-sm px-1 font-medium outline-none"
          onClick={onSort}
        >
          {children}
          <span
            className={cn(
              HEAD_CONTROL,
              "transition-colors",
              direction === null
                ? "text-foreground group-hover/sort:bg-pressed"
                : HEAD_CONTROL_ON
            )}
          >
            <Icon aria-hidden className="size-4" />
          </span>
        </button>
        {filter}
      </span>
    </TableHead>
  );
}

/** A column heading that filters its column but does not sort it. */
function TableFilterHead({
  filter,
  children,
  ...props
}: React.ComponentProps<"th"> & { filter?: React.ReactNode }) {
  return (
    <TableHead {...props}>
      <span className="inline-flex items-center gap-2">
        {children}
        {filter}
      </span>
    </TableHead>
  );
}

/**
 * DGA's filter control for a column heading: the funnel in a 20px box, dark
 * while the column is filtered. It is a popover's trigger, so it goes inside
 * a `Popover` or `Filtration` whose content holds the column's options.
 */
function TableFilterButton({
  className,
  active = false,
  ...props
}: PopoverPrimitive.Trigger.Props & {
  /** The column has a filter on. */
  active?: boolean;
}) {
  return (
    <PopoverPrimitive.Trigger
      data-slot="table-filter"
      data-active={active ? "" : undefined}
      className={cn(
        HEAD_CONTROL,
        "text-foreground hover:bg-pressed aria-expanded:bg-pressed focus-visible:focus-ring relative transition-colors outline-none after:absolute after:-inset-1.5",
        active &&
          cn(
            HEAD_CONTROL_ON,
            "hover:bg-foreground aria-expanded:bg-foreground"
          ),
        className
      )}
      {...props}
    >
      <FunnelIcon aria-hidden className="size-4" />
    </PopoverPrimitive.Trigger>
  );
}

function TableCell({ className, ...props }: React.ComponentProps<"td">) {
  return (
    <td
      data-slot="table-cell"
      className={cn(
        "h-12 px-4 py-2 align-middle whitespace-nowrap [&:has([role=checkbox])]:pe-0",
        className
      )}
      {...props}
    />
  );
}

function TableCaption({
  className,
  ...props
}: React.ComponentProps<"caption">) {
  return (
    <caption
      data-slot="table-caption"
      className={cn("text-muted-foreground mt-4 text-sm", className)}
      {...props}
    />
  );
}

export {
  Table,
  TableHeader,
  TableBody,
  TableFooter,
  TableHead,
  TableSortHead,
  TableFilterHead,
  TableFilterButton,
  TableRow,
  TableCell,
  TableCaption,
};
