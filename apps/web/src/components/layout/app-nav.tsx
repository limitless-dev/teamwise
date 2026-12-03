import type { ComponentType } from "react";
import { Link, useLocation } from "@tanstack/react-router";
import {
  ActivityIcon,
  BellRingIcon,
  CalendarRangeIcon,
  GitMergeIcon,
  GitPullRequestIcon,
  KanbanIcon,
  MessageCircleQuestionIcon,
  PlugZapIcon,
  SettingsIcon,
  ShieldCheckIcon,
  TagIcon,
} from "lucide-react";

import {
  Avatar,
  NavDrawer,
  NavDrawerBadge,
  NavDrawerItem,
  NavDrawerLabel,
  NavDrawerList,
  NavDrawerSeparator,
  NavDrawerSubItem,
  NavDrawerSubmenu,
  NavHeader,
  NavHeaderActions,
  NavHeaderLogo,
  NavHeaderMenuButton,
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
};

type SubItem = {
  to: Destination;
  title: string;
  /** Also current on pages below this one. */
  matchPrefix?: boolean;
};

const WORK: Array<NavItem> = [
  { to: "/", title: "Needs my attention", icon: BellRingIcon },
  { to: "/sprints", title: "Sprints and workload", icon: KanbanIcon },
  { to: "/merge-requests", title: "Merge Requests", icon: GitPullRequestIcon },
  { to: "/environments", title: "Environments", icon: GitMergeIcon },
  { to: "/releases", title: "Releases", icon: TagIcon },
  { to: "/timeline", title: "Timeline", icon: CalendarRangeIcon },
  {
    to: "/quality",
    title: "Coverage and vulnerabilities",
    icon: ShieldCheckIcon,
  },
];

const ASK: NavItem = {
  to: "/ask",
  title: "Ask",
  icon: MessageCircleQuestionIcon,
};

const SYSTEM: Array<NavItem> = [
  { to: "/connection-check", title: "Connection check", icon: PlugZapIcon },
  { to: "/activity", title: "Activity", icon: ActivityIcon },
];

const SETTINGS: Array<SubItem> = [
  { to: "/setup", title: "Setup" },
  { to: "/settings/projects", title: "Projects", matchPrefix: true },
  { to: "/settings/members", title: "Members" },
  { to: "/settings/refresh", title: "Refresh and thresholds" },
  { to: "/settings/ai", title: "AI" },
];

const isCurrent = (pathname: string, item: SubItem | NavItem) =>
  "matchPrefix" in item && item.matchPrefix
    ? pathname.startsWith(item.to)
    : pathname === item.to;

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

/** The bar across the top: the drawer's button, the name, and who and what. */
export function AppHeader() {
  return (
    <NavHeader>
      <NavHeaderStart>
        <NavHeaderMenuButton />
        <NavHeaderLogo>
          <Brand />
        </NavHeaderLogo>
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

/** Every page, the settings folded under one row. */
export function AppNavDrawer() {
  const { data: report } = useLatestConnectionCheck();
  const { data: attention } = useAttention();
  const { data: ai } = useAiStatus();
  const pathname = useLocation({ select: (location) => location.pathname });
  const close = useCloseOnNavigate();

  const work = ai?.configured ? [...WORK, ASK] : WORK;
  const badges: Partial<Record<Destination, number>> = {
    "/": attention?.counts.personal,
    "/connection-check": report?.totals.fail,
  };

  return (
    <NavDrawer header={<Brand />}>
      <NavDrawerList>
        {work.map((item) => (
          <PageLink key={item.to} item={item} badge={badges[item.to]} />
        ))}
        <NavDrawerSeparator />
        {SYSTEM.map((item) => (
          <PageLink key={item.to} item={item} badge={badges[item.to]} />
        ))}
        <NavDrawerSeparator />
        <NavDrawerSubmenu
          label="Settings"
          icon={<SettingsIcon aria-hidden />}
          containsCurrent={SETTINGS.some((item) => isCurrent(pathname, item))}
        >
          {SETTINGS.map((item) => (
            <NavDrawerSubItem
              key={item.to}
              active={isCurrent(pathname, item)}
              render={<Link to={item.to} onClick={close} />}
            >
              <NavDrawerLabel>{item.title}</NavDrawerLabel>
            </NavDrawerSubItem>
          ))}
        </NavDrawerSubmenu>
      </NavDrawerList>
    </NavDrawer>
  );
}
