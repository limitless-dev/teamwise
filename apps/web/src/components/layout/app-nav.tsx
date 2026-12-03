import { Fragment, type ComponentType } from "react";
import { Link, useLocation } from "@tanstack/react-router";
import {
  ActivityIcon,
  BellRingIcon,
  CalendarRangeIcon,
  FolderKanbanIcon,
  GitMergeIcon,
  GitPullRequestIcon,
  KanbanIcon,
  ListChecksIcon,
  MenuIcon,
  MessageCircleQuestionIcon,
  PanelLeftCloseIcon,
  PlugZapIcon,
  ShieldCheckIcon,
  SparklesIcon,
  TagIcon,
  TimerResetIcon,
  UsersIcon,
  XIcon,
} from "lucide-react";

import {
  Avatar,
  NavDrawer,
  NavDrawerBadge,
  NavDrawerItem,
  NavDrawerLabel,
  NavDrawerList,
  NavDrawerSeparator,
  NavDrawerToggle,
  NavHeader,
  NavHeaderActions,
  NavHeaderItem,
  NavHeaderItems,
  NavHeaderLogo,
  NavHeaderStart,
  Skeleton,
  useNavShell,
} from "@teamwise/ui";

import { useAiStatus } from "@/hooks/api/use-ai";
import { useIdentity } from "@/hooks/api/use-app-info";
import { useLatestConnectionCheck } from "@/hooks/api/use-connection-check";
import { useAttention } from "@/hooks/api/use-dashboards";
import { ModeBadge } from "@/components/layout/mode-badge";
import { ThemeToggle } from "@/components/layout/theme-toggle";

type Destination =
  | "/"
  | "/environments"
  | "/sprints"
  | "/merge-requests"
  | "/releases"
  | "/timeline"
  | "/quality"
  | "/ask"
  | "/activity"
  | "/connection-check"
  | "/setup"
  | "/settings/projects"
  | "/settings/members"
  | "/settings/refresh"
  | "/settings/ai";

type NavItem = {
  to: Destination;
  title: string;
  icon: ComponentType<{ "aria-hidden"?: boolean }>;
  /** Also current on pages below this one. */
  matchPrefix?: boolean;
};

/**
 * The header names the three areas of teamwise; the drawer lists the pages
 * of the area you are in.
 */
type Section = {
  id: "dashboards" | "system" | "settings";
  title: string;
  items: Array<NavItem>;
};

const ASK: NavItem = {
  to: "/ask",
  title: "Ask",
  icon: MessageCircleQuestionIcon,
};

const SECTIONS: Array<Section> = [
  {
    id: "dashboards",
    title: "Dashboards",
    items: [
      { to: "/", title: "Needs my attention", icon: BellRingIcon },
      { to: "/sprints", title: "Sprints and workload", icon: KanbanIcon },
      {
        to: "/merge-requests",
        title: "Merge Requests",
        icon: GitPullRequestIcon,
      },
      { to: "/environments", title: "Environments", icon: GitMergeIcon },
      { to: "/releases", title: "Releases", icon: TagIcon },
      { to: "/timeline", title: "Timeline", icon: CalendarRangeIcon },
      {
        to: "/quality",
        title: "Coverage and vulnerabilities",
        icon: ShieldCheckIcon,
      },
    ],
  },
  {
    id: "system",
    // Not "Teamwise": the tab sits beside the name and would read as it twice.
    title: "System",
    items: [
      {
        to: "/connection-check",
        title: "Connection check",
        icon: PlugZapIcon,
      },
      { to: "/activity", title: "Activity", icon: ActivityIcon },
    ],
  },
  {
    id: "settings",
    title: "Settings",
    items: [
      { to: "/setup", title: "Setup", icon: ListChecksIcon },
      {
        to: "/settings/projects",
        title: "Projects",
        icon: FolderKanbanIcon,
        matchPrefix: true,
      },
      { to: "/settings/members", title: "Members", icon: UsersIcon },
      {
        to: "/settings/refresh",
        title: "Refresh and thresholds",
        icon: TimerResetIcon,
      },
      { to: "/settings/ai", title: "AI", icon: SparklesIcon },
    ],
  },
];

const isCurrent = (pathname: string, item: NavItem) =>
  item.matchPrefix ? pathname.startsWith(item.to) : pathname === item.to;

/** The areas as they stand now: Ask joins the dashboards once AI is set up. */
function useSections() {
  const { data: ai } = useAiStatus();
  const pathname = useLocation({ select: (location) => location.pathname });
  const sections = SECTIONS.map((section) =>
    section.id === "dashboards" && ai?.configured
      ? { ...section, items: [...section.items, ASK] }
      : section
  );
  const current =
    sections.find((section) =>
      section.items.some((item) => isCurrent(pathname, item))
    ) ?? sections[0]!;
  return { sections, current, pathname };
}

/** What is waiting, by page: shown on the page's row and its area's tab. */
function useBadges(): Partial<Record<Destination, number>> {
  const { data: report } = useLatestConnectionCheck();
  const { data: attention } = useAttention();
  return {
    "/": attention?.counts.personal,
    "/connection-check": report?.totals.fail,
  };
}

/** Over the page (narrow screens) the drawer shuts once a page is chosen. */
function useCloseOnNavigate() {
  const { overlay, setOpen } = useNavShell();
  return () => {
    if (overlay) setOpen(false);
  };
}

function Brand() {
  return (
    <Link
      to="/"
      className="focus-visible:focus-ring flex items-center gap-2 rounded-sm outline-none"
    >
      <span className="bg-primary text-primary-foreground flex size-8 shrink-0 items-center justify-center rounded-sm text-base font-bold">
        T
      </span>
      <span className="text-heading text-lg font-semibold">Teamwise</span>
    </Link>
  );
}

/** Who the tokens belong to, so it is always clear whose work is on screen. */
function SignedInAs() {
  const { data, isPending } = useIdentity();
  if (isPending) {
    return <Skeleton className="ms-4 h-8 w-36 max-sm:hidden" />;
  }

  const identity =
    data?.gitlab.status === "ok"
      ? data.gitlab
      : data?.jira.status === "ok"
        ? data.jira
        : null;

  return (
    <div className="flex items-center gap-2 ps-4 text-sm leading-tight max-sm:hidden">
      {identity ? (
        <>
          <Avatar name={identity.displayName} size="sm" />
          <div className="min-w-0">
            <div className="text-muted-foreground text-xs">Signed in as</div>
            <div className="max-w-48 truncate font-medium">
              {identity.displayName}
            </div>
          </div>
        </>
      ) : (
        <div
          className="text-muted-foreground max-w-48 text-xs"
          title="Not signed in to Jira or GitLab. See the connection check."
        >
          Not signed in to Jira or GitLab
        </div>
      )}
    </div>
  );
}

/**
 * The bar over the page: the three areas, then who and what. While the
 * drawer is shut it also carries the name and the button that reopens it.
 */
export function AppHeader() {
  const { open, overlay } = useNavShell();
  const { sections, current } = useSections();
  const badges = useBadges();
  return (
    <NavHeader>
      <NavHeaderStart>
        {!open || overlay ? (
          <>
            <NavDrawerToggle>
              <MenuIcon aria-hidden />
            </NavDrawerToggle>
            <NavHeaderLogo className="pe-4">
              <Brand />
            </NavHeaderLogo>
          </>
        ) : null}
        <NavHeaderItems aria-label="Areas">
          {sections.map((section) => {
            const waiting = section.items.reduce(
              (sum, item) => sum + (badges[item.to] ?? 0),
              0
            );
            return (
              <NavHeaderItem
                key={section.id}
                active={section.id === current.id}
                render={<Link to={section.items[0]!.to} />}
              >
                {section.title}
                {waiting > 0 ? (
                  <NavDrawerBadge className="ms-1">{waiting}</NavDrawerBadge>
                ) : null}
              </NavHeaderItem>
            );
          })}
        </NavHeaderItems>
      </NavHeaderStart>
      <NavHeaderActions>
        <div className="px-2">
          <ModeBadge />
        </div>
        <ThemeToggle />
        <SignedInAs />
      </NavHeaderActions>
    </NavHeader>
  );
}

function PageLink({ item, badge }: { item: NavItem; badge?: number }) {
  const pathname = useLocation({ select: (location) => location.pathname });
  const close = useCloseOnNavigate();
  return (
    <NavDrawerItem
      active={isCurrent(pathname, item)}
      render={<Link to={item.to} onClick={close} />}
    >
      <item.icon aria-hidden />
      <NavDrawerLabel>{item.title}</NavDrawerLabel>
      {badge ? <NavDrawerBadge>{badge}</NavDrawerBadge> : null}
    </NavDrawerItem>
  );
}

/**
 * The column down the side: the name, then the pages of the current area.
 * Over the page (narrow screens) the header's tabs are not shown, so the
 * drawer lists every area's pages, a line between areas.
 */
export function AppNavDrawer() {
  const { overlay } = useNavShell();
  const { sections, current } = useSections();
  const badges = useBadges();
  const shown = overlay ? sections : [current];

  return (
    <NavDrawer
      header={
        <>
          <Brand />
          <NavDrawerToggle>
            {overlay ? (
              <XIcon aria-hidden />
            ) : (
              <PanelLeftCloseIcon aria-hidden />
            )}
          </NavDrawerToggle>
        </>
      }
    >
      <NavDrawerList>
        {shown.map((section, index) => (
          <Fragment key={section.id}>
            {index > 0 ? <NavDrawerSeparator /> : null}
            {section.items.map((item) => (
              <PageLink key={item.to} item={item} badge={badges[item.to]} />
            ))}
          </Fragment>
        ))}
      </NavDrawerList>
    </NavDrawer>
  );
}
