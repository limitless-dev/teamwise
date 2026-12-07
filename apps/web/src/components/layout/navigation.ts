import type { ComponentType } from "react";
import {
  ActivityIcon,
  BellRingIcon,
  BrainIcon,
  CalendarRangeIcon,
  FlameIcon,
  FlaskConicalIcon,
  FolderKanbanIcon,
  FoldersIcon,
  GitMergeIcon,
  GitPullRequestIcon,
  KanbanIcon,
  ListChecksIcon,
  MessageCircleQuestionIcon,
  PlugZapIcon,
  ShieldCheckIcon,
  SparklesIcon,
  TagIcon,
  TagsIcon,
  TimerResetIcon,
  UserPenIcon,
  UsersIcon,
  WeightIcon,
} from "lucide-react";

/**
 * Where everything is: the one map the header's tabs, the drawer and each
 * page's breadcrumb are drawn from.
 */

export type Destination =
  | "/"
  | "/environments"
  | "/sprints"
  | "/workload"
  | "/merge-requests"
  | "/releases"
  | "/timeline"
  | "/tests"
  | "/vulnerabilities"
  | "/ask"
  | "/insights/debt"
  | "/insights/knowledge"
  | "/activity"
  | "/connection-check"
  | "/setup"
  | "/settings/projects"
  | "/settings/members"
  | "/settings/authors"
  | "/settings/areas"
  | "/settings/categories"
  | "/settings/refresh"
  | "/settings/ai";

export type NavItem = {
  to: Destination;
  title: string;
  icon: ComponentType<{ "aria-hidden"?: boolean }>;
  /** Also current on pages below this one. */
  matchPrefix?: boolean;
};

/**
 * The header names the areas of teamwise; the drawer lists the pages of the
 * area you are in. Dashboards show Jira and GitLab as they stand; Insights
 * show what teamwise worked out from the history of the code and the work.
 */
export type Section = {
  id: "dashboards" | "insights" | "system" | "settings";
  title: string;
  items: Array<NavItem>;
};

/** Listed with the dashboards once AI is set up; it is a dashboard either way. */
export const ASK: NavItem = {
  to: "/ask",
  title: "Ask",
  icon: MessageCircleQuestionIcon,
};

export const SECTIONS: Array<Section> = [
  {
    id: "dashboards",
    title: "Dashboards",
    items: [
      { to: "/", title: "Needs my attention", icon: BellRingIcon },
      { to: "/sprints", title: "Sprints", icon: KanbanIcon },
      { to: "/workload", title: "Workload", icon: WeightIcon },
      {
        to: "/merge-requests",
        title: "Merge Requests",
        icon: GitPullRequestIcon,
      },
      { to: "/environments", title: "Environments", icon: GitMergeIcon },
      { to: "/releases", title: "Releases", icon: TagIcon },
      { to: "/timeline", title: "Timeline", icon: CalendarRangeIcon },
      { to: "/tests", title: "Tests and coverage", icon: FlaskConicalIcon },
      {
        to: "/vulnerabilities",
        title: "Vulnerabilities",
        icon: ShieldCheckIcon,
      },
    ],
  },
  {
    id: "insights",
    title: "Insights",
    items: [
      { to: "/insights/debt", title: "Technical debt", icon: FlameIcon },
      { to: "/insights/knowledge", title: "Knowledge", icon: BrainIcon },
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
      { to: "/settings/authors", title: "Authors", icon: UserPenIcon },
      { to: "/settings/categories", title: "Categories", icon: TagsIcon },
      { to: "/settings/areas", title: "Areas", icon: FoldersIcon },
      {
        to: "/settings/refresh",
        title: "Refresh and thresholds",
        icon: TimerResetIcon,
      },
      { to: "/settings/ai", title: "AI", icon: SparklesIcon },
    ],
  },
];

export const isCurrent = (pathname: string, item: NavItem) =>
  item.matchPrefix ? pathname.startsWith(item.to) : pathname === item.to;

/** The area and the page an address belongs to, whether or not Ask is listed. */
export function placeOf(
  pathname: string
): { section: Section; item: NavItem } | null {
  for (const section of SECTIONS) {
    const items =
      section.id === "dashboards" ? [...section.items, ASK] : section.items;
    const item = items.find((candidate) => isCurrent(pathname, candidate));
    if (item) return { section, item };
  }
  return null;
}
