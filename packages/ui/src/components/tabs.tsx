"use client";

import { Tabs as TabsPrimitive } from "@base-ui/react/tabs";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@teamwise/ui/lib/utils";

function Tabs({
  className,
  orientation = "horizontal",
  ...props
}: TabsPrimitive.Root.Props) {
  return (
    <TabsPrimitive.Root
      data-slot="tabs"
      data-orientation={orientation}
      className={cn(
        "group/tabs flex gap-4 data-horizontal:flex-col",
        className
      )}
      {...props}
    />
  );
}

// DGA has two things here. "default" is the tabs on their own. "line" is its
// Tab List: the same tabs sitting on a 3px track that runs the full width,
// with the selected tab's indicator lying over it.
const tabsListVariants = cva(
  "group/tabs-list text-paragraph relative inline-flex w-fit max-w-full items-stretch group-data-horizontal/tabs:overflow-x-auto group-data-vertical/tabs:h-fit group-data-vertical/tabs:flex-col",
  {
    variants: {
      variant: {
        default: "",
        line: "before:bg-border group-data-horizontal/tabs:w-full before:absolute before:rounded-full group-data-horizontal/tabs:before:inset-x-0 group-data-horizontal/tabs:before:bottom-0 group-data-horizontal/tabs:before:h-[3px] group-data-vertical/tabs:before:inset-y-0 group-data-vertical/tabs:before:start-0 group-data-vertical/tabs:before:w-[3px]",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

function TabsList({
  className,
  variant = "default",
  size = "default",
  ...props
}: TabsPrimitive.List.Props &
  VariantProps<typeof tabsListVariants> & {
    /** Tab height: 36, 44 or 52 across; 24, 32 or 40 down the side. */
    size?: "sm" | "default" | "lg";
  }) {
  return (
    <TabsPrimitive.List
      data-slot="tabs-list"
      data-variant={variant}
      data-size={size}
      className={cn(tabsListVariants({ variant }), className)}
      {...props}
    />
  );
}

function TabsTrigger({ className, ...props }: TabsPrimitive.Tab.Props) {
  return (
    <TabsPrimitive.Tab
      data-slot="tabs-trigger"
      className={cn(
        "text-paragraph hover:bg-accent hover:text-foreground active:bg-pressed disabled:text-disabled-foreground aria-disabled:text-disabled-foreground data-active:text-foreground relative inline-flex shrink-0 items-center justify-center gap-1 rounded-sm text-sm whitespace-nowrap transition-colors outline-none focus-visible:outline-[3px] focus-visible:-outline-offset-[3px] focus-visible:outline-solid disabled:pointer-events-none aria-disabled:pointer-events-none data-active:hover:bg-transparent [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        // Across: medium weight, bold once selected; padding sets the height.
        "group-data-horizontal/tabs:font-medium group-data-horizontal/tabs:group-data-[size=default]/tabs-list:px-4 group-data-horizontal/tabs:group-data-[size=default]/tabs-list:py-3 group-data-horizontal/tabs:group-data-[size=lg]/tabs-list:p-4 group-data-horizontal/tabs:group-data-[size=sm]/tabs-list:px-3 group-data-horizontal/tabs:group-data-[size=sm]/tabs-list:py-2 group-data-horizontal/tabs:data-active:font-bold",
        // Down the side: regular weight, semibold once selected.
        "group-data-vertical/tabs:w-full group-data-vertical/tabs:justify-start group-data-vertical/tabs:font-normal group-data-vertical/tabs:group-data-[size=default]/tabs-list:px-3 group-data-vertical/tabs:group-data-[size=default]/tabs-list:py-1.5 group-data-vertical/tabs:group-data-[size=lg]/tabs-list:px-3 group-data-vertical/tabs:group-data-[size=lg]/tabs-list:py-2 group-data-vertical/tabs:group-data-[size=lg]/tabs-list:text-base group-data-vertical/tabs:group-data-[size=sm]/tabs-list:px-1.5 group-data-vertical/tabs:group-data-[size=sm]/tabs-list:py-0.5 group-data-vertical/tabs:data-active:font-semibold",
        // The indicator: black while a tab is hovered, brand once selected.
        "after:bg-foreground data-active:after:bg-primary after:absolute after:rounded-full after:opacity-0 group-data-horizontal/tabs:after:inset-x-4 group-data-horizontal/tabs:after:bottom-0 group-data-horizontal/tabs:after:h-[3px] group-data-vertical/tabs:after:inset-y-2 group-data-vertical/tabs:after:start-0 group-data-vertical/tabs:after:w-[3px] group-data-horizontal/tabs:group-data-[size=sm]/tabs-list:after:inset-x-3 group-data-vertical/tabs:group-data-[size=sm]/tabs-list:after:inset-y-1 hover:after:opacity-100 disabled:after:hidden data-active:after:opacity-100",
        className
      )}
      {...props}
    />
  );
}

function TabsContent({ className, ...props }: TabsPrimitive.Panel.Props) {
  return (
    <TabsPrimitive.Panel
      data-slot="tabs-content"
      className={cn("flex-1 text-sm outline-none", className)}
      {...props}
    />
  );
}

export { Tabs, TabsList, TabsTrigger, TabsContent, tabsListVariants };
