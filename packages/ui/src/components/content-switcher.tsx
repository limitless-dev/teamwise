"use client";

import { Tabs as TabsPrimitive } from "@base-ui/react/tabs";

import { cn } from "@teamwise/ui/lib/utils";

/**
 * DGA content switcher: joined segments, the selected one filled dark. It is
 * a tab list, so it goes inside `Tabs` in place of `TabsList`.
 */
function ContentSwitcher({
  className,
  size = "default",
  ...props
}: TabsPrimitive.List.Props & { size?: "sm" | "default" | "lg" }) {
  return (
    <TabsPrimitive.List
      data-slot="content-switcher"
      data-size={size}
      className={cn(
        "group/content-switcher inline-flex w-fit max-w-full items-stretch overflow-hidden rounded-md data-[size=default]:h-10 data-[size=lg]:h-12 data-[size=sm]:h-8",
        className
      )}
      {...props}
    />
  );
}

function ContentSwitcherItem({ className, ...props }: TabsPrimitive.Tab.Props) {
  return (
    <TabsPrimitive.Tab
      data-slot="content-switcher-item"
      className={cn(
        "border-border bg-secondary text-foreground hover:bg-secondary-hover data-active:bg-foreground data-active:text-background disabled:text-disabled-foreground focus-visible:focus-ring-filled data-active:hover:bg-foreground relative inline-flex min-w-[76px] shrink-0 items-center justify-center gap-1 font-normal whitespace-nowrap transition-colors outline-none not-first:border-s group-data-[size=default]/content-switcher:px-3 group-data-[size=default]/content-switcher:text-lg group-data-[size=lg]/content-switcher:px-4 group-data-[size=lg]/content-switcher:text-xl group-data-[size=sm]/content-switcher:px-2 group-data-[size=sm]/content-switcher:text-base disabled:pointer-events-none data-active:border-transparent [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className
      )}
      {...props}
    />
  );
}

export { ContentSwitcher, ContentSwitcherItem };
