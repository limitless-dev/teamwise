import { Fragment } from "react";
import { Link, useLocation } from "@tanstack/react-router";
import { MenuIcon, PanelLeftCloseIcon, XIcon } from "lucide-react";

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

import { avatarSources } from "@/lib/avatars";
import { useAiStatus } from "@/hooks/api/use-ai";
import { useIdentity } from "@/hooks/api/use-app-info";
import { useLatestConnectionCheck } from "@/hooks/api/use-connection-check";
import { useAttention } from "@/hooks/api/use-dashboards";
import { ModeBadge } from "@/components/layout/mode-badge";
import {
  ASK,
  isCurrent,
  SECTIONS,
  type Destination,
  type NavItem,
} from "@/components/layout/navigation";
import { ThemeToggle } from "@/components/layout/theme-toggle";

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
    "/": attention?.counts.first,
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
          <Avatar
            name={identity.displayName}
            src={avatarSources({
              gitlab:
                data?.gitlab.status === "ok" ? data.gitlab.username : null,
              jira: data?.jira.status === "ok" ? data.jira.username : null,
            })}
            size="sm"
          />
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
