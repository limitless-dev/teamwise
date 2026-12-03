"use client";

import type * as React from "react";
import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { MenuIcon } from "lucide-react";

import { useNavShell } from "@teamwise/ui/components/nav-drawer";
import { cn } from "@teamwise/ui/lib/utils";

/**
 * DGA navigation header: 72 high, the logo and menu at the start and the
 * actions at the end, with a line under it.
 */
function NavHeader({
  divider = true,
  className,
  ...props
}: React.ComponentProps<"header"> & { divider?: boolean }) {
  return (
    <header
      data-slot="nav-header"
      className={cn(
        "bg-sidebar text-sidebar-foreground sticky top-0 z-30 flex h-18 shrink-0 items-center justify-between gap-4 px-8 max-sm:px-4",
        divider && "border-b",
        className
      )}
      {...props}
    />
  );
}

/** The start of the header: menu button, logo, then any menu items. */
function NavHeaderStart({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="nav-header-start"
      className={cn("flex min-w-0 flex-1 items-center gap-4", className)}
      {...props}
    />
  );
}

/** Opens and closes the navigation drawer. */
function NavHeaderMenuButton({
  className,
  ...props
}: Omit<React.ComponentProps<"button">, "children">) {
  const { open, toggle } = useNavShell();
  return (
    <button
      type="button"
      data-slot="nav-header-menu-button"
      aria-label={open ? "Hide navigation" : "Show navigation"}
      aria-expanded={open}
      className={cn(
        "group/menu-button -ms-2 flex h-18 shrink-0 items-center outline-none",
        className
      )}
      onClick={toggle}
      {...props}
    >
      <span className="text-foreground group-hover/menu-button:bg-accent group-active/menu-button:bg-pressed group-focus-visible/menu-button:focus-ring-inset grid size-10 place-items-center rounded-sm transition-colors">
        <MenuIcon aria-hidden className="size-6" />
      </span>
    </button>
  );
}

function NavHeaderLogo({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="nav-header-logo"
      className={cn("flex shrink-0 items-center gap-2", className)}
      {...props}
    />
  );
}

// A header link or action: the full 72 high, with a 6px bar along its
// bottom. Hover is a grey fill and bar; the current one is the brand fill
// with white text and a light green bar.
const ITEM =
  "text-foreground hover:bg-accent active:bg-pressed hover:after:bg-sidebar-indicator active:after:bg-heading data-active:bg-primary data-active:text-primary-foreground data-active:hover:bg-primary-hover data-active:active:bg-primary-pressed data-active:after:bg-primary-indicator disabled:text-disabled-foreground aria-disabled:text-disabled-foreground focus-visible:focus-ring-inset relative inline-flex h-18 shrink-0 cursor-pointer items-center justify-center gap-1 rounded-sm px-4 py-2 text-base font-medium whitespace-nowrap outline-none transition-colors after:absolute after:inset-x-2 after:bottom-0 after:h-1.5 after:rounded-full disabled:pointer-events-none disabled:after:hidden aria-disabled:pointer-events-none aria-disabled:after:hidden data-active:font-semibold [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-6";

function NavHeaderItems({ className, ...props }: React.ComponentProps<"nav">) {
  return (
    <nav
      data-slot="nav-header-items"
      className={cn("flex items-center max-[959px]:hidden", className)}
      {...props}
    />
  );
}

/** A link in the header's menu. Pass `render` to make it a router link. */
function NavHeaderItem({
  active = false,
  className,
  render,
  ...props
}: useRender.ComponentProps<"a"> & { active?: boolean }) {
  return useRender({
    defaultTagName: "a",
    props: mergeProps<"a">(
      {
        className: cn(ITEM, className),
        "aria-current": active ? "page" : undefined,
      },
      props
    ),
    render,
    state: { slot: "nav-header-item", active },
  });
}

function NavHeaderActions({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="nav-header-actions"
      className={cn("flex shrink-0 items-center justify-end", className)}
      {...props}
    />
  );
}

/** An action at the end of the header: an icon, with or without a label. */
function NavHeaderAction({
  active = false,
  className,
  render,
  ...props
}: useRender.ComponentProps<"button"> & { active?: boolean }) {
  return useRender({
    defaultTagName: "button",
    props: mergeProps<"button">(
      { type: "button", className: cn(ITEM, "min-w-18", className) },
      props
    ),
    render,
    state: { slot: "nav-header-action", active },
  });
}

export {
  NavHeader,
  NavHeaderStart,
  NavHeaderMenuButton,
  NavHeaderLogo,
  NavHeaderItems,
  NavHeaderItem,
  NavHeaderActions,
  NavHeaderAction,
};
