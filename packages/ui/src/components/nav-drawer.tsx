"use client";

import * as React from "react";
import { Collapsible as CollapsiblePrimitive } from "@base-ui/react/collapsible";
import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { ChevronDownIcon } from "lucide-react";

import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@teamwise/ui/components/sheet";
import { cn } from "@teamwise/ui/lib/utils";

/** Below this width the drawer lies over the page instead of beside it. */
const OVERLAY_QUERY = "(max-width: 959px)";

type NavShellContextValue = {
  /** Whether the drawer is showing. */
  open: boolean;
  setOpen: (open: boolean) => void;
  toggle: () => void;
  /** True on a narrow screen, where the drawer opens over the page. */
  overlay: boolean;
};

const NavShellContext = React.createContext<NavShellContextValue | null>(null);

function useNavShell(): NavShellContextValue {
  const context = React.useContext(NavShellContext);
  if (!context) throw new Error("useNavShell must be used within a NavShell");
  return context;
}

/**
 * The DGA UI shell: the navigation drawer as a full-height column carrying
 * the logo, and beside it the navigation header over the page. Together
 * they read as one L-shaped frame. The shell holds whether the drawer is
 * open, which the toggle buttons and Ctrl or Cmd+B change. Beside the page
 * the choice is remembered; over it (narrow screens) the drawer starts closed.
 */
function NavShell({
  defaultOpen = true,
  storageKey = "nav-drawer",
  className,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  defaultOpen?: boolean;
  /** Where the open or closed choice is kept in localStorage. */
  storageKey?: string;
}) {
  const [overlay, setOverlay] = React.useState(
    () => window.matchMedia(OVERLAY_QUERY).matches
  );
  const [docked, setDocked] = React.useState(() => {
    const stored = localStorage.getItem(storageKey);
    return stored === null ? defaultOpen : stored === "open";
  });
  const [floating, setFloating] = React.useState(false);

  React.useEffect(() => {
    const media = window.matchMedia(OVERLAY_QUERY);
    const onChange = () => {
      setOverlay(media.matches);
      setFloating(false);
    };
    media.addEventListener("change", onChange);
    return () => {
      media.removeEventListener("change", onChange);
    };
  }, []);

  const open = overlay ? floating : docked;
  const setOpen = React.useCallback(
    (next: boolean) => {
      if (overlay) {
        setFloating(next);
        return;
      }
      setDocked(next);
      localStorage.setItem(storageKey, next ? "open" : "closed");
    },
    [overlay, storageKey]
  );
  const toggle = React.useCallback(() => {
    setOpen(!open);
  }, [open, setOpen]);

  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === "b" && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        toggle();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [toggle]);

  const value = React.useMemo(
    () => ({ open, setOpen, toggle, overlay }),
    [open, setOpen, toggle, overlay]
  );

  return (
    <NavShellContext.Provider value={value}>
      <div
        data-slot="nav-shell"
        className={cn("flex min-h-svh", className)}
        {...props}
      >
        {children}
      </div>
    </NavShellContext.Provider>
  );
}

/** The column beside the drawer: the header, then the page. */
function NavShellBody({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="nav-shell-body"
      className={cn("flex min-w-0 flex-1 flex-col", className)}
      {...props}
    />
  );
}

function NavShellMain({ className, ...props }: React.ComponentProps<"main">) {
  return (
    <main
      data-slot="nav-shell-main"
      className={cn("min-w-0 flex-1", className)}
      {...props}
    />
  );
}

/**
 * DGA navigation drawer: 256 wide and the full height of the window, with a
 * line down its trailing edge and `header` (the logo, and the button that
 * closes it) in a 72px band at its top. That band has no line under it, so
 * the logo and the rows read as one column. On a narrow screen the same
 * drawer opens over the page.
 */
function NavDrawer({
  header,
  label = "Main navigation",
  className,
  children,
}: {
  header?: React.ReactNode;
  /** Names the navigation for assistive technology. */
  label?: string;
  className?: string;
  children: React.ReactNode;
}) {
  const { open, setOpen, overlay } = useNavShell();

  const inside = (
    <>
      {header ? (
        <div
          data-slot="nav-drawer-header"
          className="flex h-18 shrink-0 items-center justify-between gap-2 ps-8 pe-4"
        >
          {header}
        </div>
      ) : null}
      <nav aria-label={label} className="min-h-0 flex-1 overflow-y-auto">
        {children}
      </nav>
    </>
  );

  if (overlay) {
    return (
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent
          side="left"
          showCloseButton={false}
          data-slot="nav-drawer"
          className={cn(
            "bg-sidebar text-sidebar-foreground max-w-[85vw] gap-0 overflow-hidden p-0 shadow-2xl data-[side=left]:w-64",
            className
          )}
        >
          <SheetHeader className="sr-only">
            <SheetTitle>{label}</SheetTitle>
            <SheetDescription>The pages of this application.</SheetDescription>
          </SheetHeader>
          {inside}
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <aside
      data-slot="nav-drawer"
      data-state={open ? "open" : "closed"}
      inert={!open}
      className={cn(
        "bg-sidebar text-sidebar-foreground sticky top-0 h-svh w-64 shrink-0 overflow-hidden border-e transition-[width] duration-200 ease-out data-[state=closed]:w-0 data-[state=closed]:border-e-0",
        className
      )}
    >
      <div className="flex h-full w-64 flex-col">{inside}</div>
    </aside>
  );
}

/**
 * Opens or closes the drawer. Put one in the drawer's header to close it
 * and one in the navigation header to bring it back.
 */
function NavDrawerToggle({
  className,
  children,
  ...props
}: React.ComponentProps<"button">) {
  const { open, toggle } = useNavShell();
  return (
    <button
      type="button"
      data-slot="nav-drawer-toggle"
      aria-label={open ? "Hide navigation" : "Show navigation"}
      aria-expanded={open}
      className={cn(
        "text-foreground hover:bg-accent active:bg-pressed focus-visible:focus-ring-inset grid size-10 shrink-0 place-items-center rounded-sm transition-colors outline-none [&_svg]:size-5",
        className
      )}
      onClick={toggle}
      {...props}
    >
      {children}
    </button>
  );
}

function NavDrawerList({ className, ...props }: React.ComponentProps<"ul">) {
  return (
    <ul
      data-slot="nav-drawer-list"
      className={cn("flex flex-col px-4 pt-2 pb-20", className)}
      {...props}
    />
  );
}

// A navigation row: 36 high or taller when its label wraps, with a rounded
// bar on its leading edge. The bar is grey on hover, dark while pressed and
// brand on the current page, whose row is also filled and set in brand text
// and looks the same hovered or pressed.
const ROW =
  "group/nav-row text-sidebar-foreground hover:bg-sidebar-accent active:bg-sidebar-pressed hover:before:bg-sidebar-indicator active:before:bg-heading data-active:bg-sidebar-pressed data-active:text-sidebar-primary data-active:before:bg-sidebar-primary data-active:hover:bg-sidebar-pressed data-active:hover:before:bg-sidebar-primary data-active:active:before:bg-sidebar-primary aria-disabled:text-disabled-foreground focus-visible:focus-ring-inset relative flex min-h-9 w-full cursor-pointer items-center gap-2 rounded-sm py-2 pe-4 text-start text-sm outline-none transition-colors before:absolute before:start-0 before:top-1/2 before:h-6 before:w-1.5 before:-translate-y-1/2 before:rounded-full aria-disabled:pointer-events-none aria-disabled:before:hidden [&_svg]:size-4 [&_svg]:shrink-0";

/** A first-level page. Pass `render` to make it a router link. */
function NavDrawerItem({
  active = false,
  className,
  render,
  children,
  ...props
}: useRender.ComponentProps<"a"> & { active?: boolean }) {
  const row = useRender({
    defaultTagName: "a",
    props: mergeProps<"a">(
      {
        className: cn(ROW, "ps-4 font-semibold", className),
        "aria-current": active ? "page" : undefined,
        children,
      },
      props
    ),
    render,
    state: { slot: "nav-drawer-item", active },
  });
  return <li data-slot="nav-drawer-item-wrapper">{row}</li>;
}

/** The text of a row. Long labels wrap rather than cut off. */
function NavDrawerLabel({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="nav-drawer-label"
      className={cn("min-w-0 flex-1 wrap-anywhere", className)}
      {...props}
    />
  );
}

/** A count at the end of a row. */
function NavDrawerBadge({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="nav-drawer-badge"
      className={cn(
        "border-tag-border bg-tag text-tag-foreground text-2xs flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full border px-2 font-semibold tabular-nums",
        className
      )}
      {...props}
    />
  );
}

/**
 * A first-level row that opens a group of second-level pages. While shut it
 * is marked as current if one of its pages is.
 */
function NavDrawerSubmenu({
  label,
  icon,
  containsCurrent = false,
  defaultOpen,
  className,
  children,
}: {
  label: React.ReactNode;
  icon?: React.ReactNode;
  /** One of the pages inside is the current page. */
  containsCurrent?: boolean;
  defaultOpen?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = React.useState(defaultOpen ?? containsCurrent);
  return (
    <CollapsiblePrimitive.Root
      render={<li />}
      data-slot="nav-drawer-submenu"
      open={open}
      onOpenChange={setOpen}
    >
      <CollapsiblePrimitive.Trigger
        data-slot="nav-drawer-submenu-trigger"
        data-active={containsCurrent && !open ? "" : undefined}
        className={cn(ROW, "ps-4 font-semibold", className)}
      >
        {icon}
        <NavDrawerLabel>{label}</NavDrawerLabel>
        <ChevronDownIcon
          aria-hidden
          className="transition-transform duration-200 group-data-[panel-open]/nav-row:rotate-180"
        />
      </CollapsiblePrimitive.Trigger>
      <CollapsiblePrimitive.Panel className="h-(--collapsible-panel-height) overflow-hidden transition-[height] duration-200 ease-out data-ending-style:h-0 data-starting-style:h-0">
        <ul data-slot="nav-drawer-sublist" className="flex flex-col">
          {children}
        </ul>
      </CollapsiblePrimitive.Panel>
    </CollapsiblePrimitive.Root>
  );
}

/** A second-level page: indented, regular weight, no icon. */
function NavDrawerSubItem({
  active = false,
  className,
  render,
  children,
  ...props
}: useRender.ComponentProps<"a"> & { active?: boolean }) {
  const row = useRender({
    defaultTagName: "a",
    props: mergeProps<"a">(
      {
        className: cn(
          ROW,
          "ps-10 font-normal data-active:font-semibold",
          className
        ),
        "aria-current": active ? "page" : undefined,
        children,
      },
      props
    ),
    render,
    state: { slot: "nav-drawer-sub-item", active },
  });
  return <li data-slot="nav-drawer-sub-item-wrapper">{row}</li>;
}

/** The line between groups of rows. */
function NavDrawerSeparator({
  className,
  ...props
}: React.ComponentProps<"li">) {
  return (
    <li
      role="separator"
      data-slot="nav-drawer-separator"
      className={cn("px-4 py-2", className)}
      {...props}
    >
      <div className="bg-border h-px" />
    </li>
  );
}

export {
  NavShell,
  NavShellBody,
  NavShellMain,
  NavDrawer,
  NavDrawerToggle,
  NavDrawerList,
  NavDrawerItem,
  NavDrawerLabel,
  NavDrawerBadge,
  NavDrawerSubmenu,
  NavDrawerSubItem,
  NavDrawerSeparator,
  useNavShell,
};
