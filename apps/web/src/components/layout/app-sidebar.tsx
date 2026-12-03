import type { ComponentType } from "react";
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
  MessageCircleQuestionIcon,
  PlugZapIcon,
  ShieldCheckIcon,
  SparklesIcon,
  TagIcon,
  TimerResetIcon,
  UsersIcon,
} from "lucide-react";

import {
  Avatar,
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
  Skeleton,
} from "@teamwise/ui";

import { useAiStatus } from "@/hooks/api/use-ai";
import { useIdentity } from "@/hooks/api/use-app-info";
import { useLatestConnectionCheck } from "@/hooks/api/use-connection-check";
import { useAttention } from "@/hooks/api/use-dashboards";

type NavItem = {
  to:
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
  title: string;
  icon: ComponentType;
  /** Also active on pages below this one. */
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

const SETTINGS: Array<NavItem> = [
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
];

function NavLink({ item, badge }: { item: NavItem; badge?: number }) {
  const pathname = useLocation({ select: (location) => location.pathname });
  const isActive = item.matchPrefix
    ? pathname.startsWith(item.to)
    : pathname === item.to;
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        isActive={isActive}
        tooltip={item.title}
        render={<Link to={item.to} />}
      >
        <item.icon />
        <span>{item.title}</span>
      </SidebarMenuButton>
      {badge ? <SidebarMenuBadge>{badge}</SidebarMenuBadge> : null}
    </SidebarMenuItem>
  );
}

/** Who the tokens belong to, so it is always clear whose work is on screen. */
function SignedInAs() {
  const { data, isPending } = useIdentity();
  if (isPending) return <Skeleton className="h-9 w-full" />;

  const identity =
    data?.gitlab.status === "ok"
      ? data.gitlab
      : data?.jira.status === "ok"
        ? data.jira
        : null;

  return (
    <div className="flex items-center gap-2 px-4 py-1 text-xs leading-tight group-data-[collapsible=icon]:hidden">
      {identity ? (
        <>
          <Avatar name={identity.displayName} size="sm" />
          <div className="min-w-0">
            <div className="text-muted-foreground">Signed in as</div>
            <div className="truncate font-medium">{identity.displayName}</div>
          </div>
        </>
      ) : (
        <div className="text-muted-foreground">
          Not signed in to Jira or GitLab. See the connection check.
        </div>
      )}
    </div>
  );
}

function NavGroup({
  label,
  items,
  badges = {},
}: {
  label?: string;
  items: Array<NavItem>;
  badges?: Partial<Record<NavItem["to"], number>>;
}) {
  return (
    <SidebarGroup>
      {label ? <SidebarGroupLabel>{label}</SidebarGroupLabel> : null}
      <SidebarGroupContent>
        <SidebarMenu>
          {items.map((item) => (
            <NavLink key={item.to} item={item} badge={badges[item.to]} />
          ))}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );
}

export function AppSidebar() {
  const { data: report } = useLatestConnectionCheck();
  const { data: attention } = useAttention();
  const { data: ai } = useAiStatus();

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <div className="flex h-8 items-center gap-2 px-1">
          <span className="bg-primary text-primary-foreground flex size-6 shrink-0 items-center justify-center rounded-sm text-xs font-bold">
            T
          </span>
          <span className="truncate text-sm font-semibold group-data-[collapsible=icon]:hidden">
            Teamwise
          </span>
        </div>
      </SidebarHeader>
      <SidebarContent>
        <NavGroup
          items={ai?.configured ? [...WORK, ASK] : WORK}
          badges={{ "/": attention?.counts.personal }}
        />
        <NavGroup
          label="Teamwise"
          items={SYSTEM}
          badges={{ "/connection-check": report?.totals.fail }}
        />
        <NavGroup label="Settings" items={SETTINGS} />
      </SidebarContent>
      <SidebarFooter>
        <SignedInAs />
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}
