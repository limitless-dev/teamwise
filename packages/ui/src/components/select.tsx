"use client";

import * as React from "react";
import { Select as SelectPrimitive } from "@base-ui/react/select";
import { CheckIcon, ChevronDownIcon, ChevronUpIcon } from "lucide-react";

import { cn } from "@teamwise/ui/lib/utils";

/**
 * Wrapper around Base UI's Select.Root that auto-derives the `items` map from the
 * `<SelectItem>`s in its subtree. Base UI's `Select.Value` renders the raw value
 * unless `items` (value → label) is supplied; deriving it here means every
 * dropdown shows the item's label in the trigger without each call site passing
 * `items` manually. A caller-provided `items` always takes precedence.
 */
function Select<Value, Multiple extends boolean | undefined = false>({
  items,
  children,
  ...props
}: SelectPrimitive.Root.Props<Value, Multiple>) {
  const derivedItems = React.useMemo(() => {
    if (items) return items;
    const collected: Array<{ value: unknown; label: React.ReactNode }> = [];
    const walk = (nodes: React.ReactNode): void => {
      React.Children.forEach(nodes, (child) => {
        if (!React.isValidElement(child)) return;
        if (child.type === SelectItem) {
          const itemProps = child.props as {
            value?: unknown;
            children?: React.ReactNode;
          };
          collected.push({ value: itemProps.value, label: itemProps.children });
          return; // its children are the label, not nested items
        }
        const nested = (child.props as { children?: React.ReactNode }).children;
        if (nested) walk(nested);
      });
    };
    walk(children);
    return collected.length > 0 ? collected : undefined;
  }, [items, children]);

  return (
    <SelectPrimitive.Root<Value, Multiple>
      data-slot="select"
      items={derivedItems as never}
      {...props}
    >
      {children}
    </SelectPrimitive.Root>
  );
}

function SelectGroup({ className, ...props }: SelectPrimitive.Group.Props) {
  return (
    <SelectPrimitive.Group
      data-slot="select-group"
      className={cn("scroll-my-2", className)}
      {...props}
    />
  );
}

function SelectValue({ className, ...props }: SelectPrimitive.Value.Props) {
  return (
    <SelectPrimitive.Value
      data-slot="select-value"
      className={cn("flex flex-1 text-start", className)}
      {...props}
    />
  );
}

function SelectTrigger({
  className,
  size = "default",
  children,
  ...props
}: SelectPrimitive.Trigger.Props & {
  size?: "sm" | "default";
}) {
  return (
    <SelectPrimitive.Trigger
      data-slot="select-trigger"
      data-size={size}
      className={cn(
        "border-input bg-card text-foreground data-placeholder:text-muted-foreground hover:border-input-hover aria-invalid:border-destructive disabled:border-disabled-foreground disabled:text-disabled-foreground disabled:hover:border-disabled-foreground flex w-fit items-center justify-between gap-2 rounded-sm border whitespace-nowrap transition-[border-color,box-shadow] outline-none focus-visible:shadow-[inset_0_-2px_0_0_var(--input-focus),var(--shadow-md)] disabled:cursor-not-allowed data-popup-open:shadow-[inset_0_-2px_0_0_var(--input-focus),var(--shadow-md)] data-[size=default]:h-10 data-[size=default]:px-4 data-[size=default]:text-base data-[size=sm]:h-8 data-[size=sm]:px-3 data-[size=sm]:text-sm *:data-[slot=select-value]:line-clamp-1 *:data-[slot=select-value]:flex *:data-[slot=select-value]:items-center *:data-[slot=select-value]:gap-1.5 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className
      )}
      {...props}
    >
      {children}
      <SelectPrimitive.Icon
        render={
          <ChevronDownIcon className="text-foreground pointer-events-none size-5 transition-transform in-data-popup-open:rotate-180" />
        }
      />
    </SelectPrimitive.Trigger>
  );
}

function SelectContent({
  className,
  children,
  side = "bottom",
  sideOffset = 4,
  align = "start",
  alignOffset = 0,
  alignItemWithTrigger = false,
  portal = true,
  size = "default",
  ...props
}: SelectPrimitive.Popup.Props &
  Pick<
    SelectPrimitive.Positioner.Props,
    "align" | "alignOffset" | "side" | "sideOffset" | "alignItemWithTrigger"
  > & {
    portal?: boolean;
    /** The size of the field this list belongs to; its items match it. */
    size?: "sm" | "default";
  }) {
  const content = (
    <SelectPrimitive.Positioner
      side={side}
      sideOffset={sideOffset}
      align={align}
      alignOffset={alignOffset}
      alignItemWithTrigger={alignItemWithTrigger}
      className="isolate z-50"
    >
      <SelectPrimitive.Popup
        data-slot="select-content"
        data-size={size}
        data-align-trigger={alignItemWithTrigger}
        className={cn(
          "group/select-content bg-popover text-popover-foreground data-open:animate-in data-closed:animate-out data-closed:fade-out-0 data-open:fade-in-0 data-closed:zoom-out-95 data-open:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 border-border data-[side=inline-start]:slide-in-from-end-2 data-[side=inline-end]:slide-in-from-start-2 relative isolate z-50 max-h-(--available-height) w-max max-w-(--available-width) min-w-(--anchor-width) origin-(--transform-origin) overflow-x-hidden overflow-y-auto rounded-sm border shadow-xl duration-100 data-[align-trigger=true]:animate-none",
          className
        )}
        {...props}
      >
        <SelectScrollUpButton />
        <SelectPrimitive.List className="p-2">{children}</SelectPrimitive.List>
        <SelectScrollDownButton />
      </SelectPrimitive.Popup>
    </SelectPrimitive.Positioner>
  );

  if (!portal) return content;

  return <SelectPrimitive.Portal>{content}</SelectPrimitive.Portal>;
}

function SelectLabel({
  className,
  ...props
}: SelectPrimitive.GroupLabel.Props) {
  return (
    <SelectPrimitive.GroupLabel
      data-slot="select-label"
      className={cn(
        "text-muted-foreground px-2 pt-2 pb-1 text-sm font-semibold",
        className
      )}
      {...props}
    />
  );
}

function SelectItem({
  className,
  children,
  ...props
}: SelectPrimitive.Item.Props) {
  return (
    <SelectPrimitive.Item
      data-slot="select-item"
      className={cn(
        "focus:bg-accent active:bg-pressed data-disabled:text-disabled-foreground relative flex w-full cursor-default items-center gap-2 rounded-sm py-2 ps-2 pe-9 text-base outline-hidden select-none group-data-[size=sm]/select-content:text-sm data-disabled:pointer-events-none [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 *:[span]:last:flex *:[span]:last:items-center *:[span]:last:gap-2",
        className
      )}
      {...props}
    >
      <SelectPrimitive.ItemText className="flex flex-1 shrink-0 gap-2 whitespace-nowrap">
        {children}
      </SelectPrimitive.ItemText>
      <SelectPrimitive.ItemIndicator
        render={
          <span className="pointer-events-none absolute end-2 flex size-4 items-center justify-center" />
        }
      >
        <CheckIcon className="pointer-events-none" />
      </SelectPrimitive.ItemIndicator>
    </SelectPrimitive.Item>
  );
}

function SelectSeparator({
  className,
  ...props
}: SelectPrimitive.Separator.Props) {
  return (
    <SelectPrimitive.Separator
      data-slot="select-separator"
      className={cn("bg-border pointer-events-none -mx-2 my-2 h-px", className)}
      {...props}
    />
  );
}

function SelectScrollUpButton({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.ScrollUpArrow>) {
  return (
    <SelectPrimitive.ScrollUpArrow
      data-slot="select-scroll-up-button"
      className={cn(
        "bg-popover top-0 z-10 flex w-full cursor-default items-center justify-center py-1 [&_svg:not([class*='size-'])]:size-4",
        className
      )}
      {...props}
    >
      <ChevronUpIcon />
    </SelectPrimitive.ScrollUpArrow>
  );
}

function SelectScrollDownButton({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.ScrollDownArrow>) {
  return (
    <SelectPrimitive.ScrollDownArrow
      data-slot="select-scroll-down-button"
      className={cn(
        "bg-popover bottom-0 z-10 flex w-full cursor-default items-center justify-center py-1 [&_svg:not([class*='size-'])]:size-4",
        className
      )}
      {...props}
    >
      <ChevronDownIcon />
    </SelectPrimitive.ScrollDownArrow>
  );
}

/** Stands in for an option whose own value is the empty string. */
const EMPTY_OPTION = "\u0000empty";

type SelectOption = {
  value: string;
  label: React.ReactNode;
  disabled?: boolean;
};

/**
 * The whole dropdown in one piece, for the usual case of choosing one of a
 * list of text values: DGA's dropdown input, with its own list rather than
 * the browser's. An empty value means nothing is chosen yet and shows the
 * placeholder.
 */
function SelectInput({
  options,
  value,
  onValueChange,
  placeholder,
  size = "default",
  disabled,
  className,
  ...props
}: Omit<SelectPrimitive.Trigger.Props, "value" | "children"> & {
  options: Array<SelectOption>;
  value: string;
  onValueChange: (value: string) => void;
  placeholder?: string;
  size?: "sm" | "default";
}) {
  // An option may itself carry the empty value ("All Projects"). The list
  // underneath reads an empty value as nothing chosen, so such an option
  // travels under a stand-in; without one, empty shows the placeholder.
  const hasEmptyOption = options.some((option) => option.value === "");
  const inward = (outer: string) =>
    outer === "" && hasEmptyOption ? EMPTY_OPTION : outer;
  const items = options.map((option) => ({
    ...option,
    value: inward(option.value),
  }));
  return (
    <Select<string>
      items={items}
      value={value === "" && !hasEmptyOption ? null : inward(value)}
      disabled={disabled}
      onValueChange={(next) => {
        onValueChange(next === null || next === EMPTY_OPTION ? "" : next);
      }}
    >
      <SelectTrigger size={size} className={className} {...props}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent size={size}>
        {items.map((option) => (
          <SelectItem
            key={option.value}
            value={option.value}
            disabled={option.disabled}
          >
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export {
  SelectInput,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectScrollDownButton,
  SelectScrollUpButton,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
};
export type { SelectOption };
