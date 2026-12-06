import type { ReactNode } from "react";
import { Link, useLocation } from "@tanstack/react-router";

import type { Freshness } from "@teamwise/contracts";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
  cn,
} from "@teamwise/ui";

import {
  FreshnessProblems,
  FreshnessStatus,
} from "@/components/dashboard/freshness";
import { placeOf } from "@/components/layout/navigation";

/**
 * Where this page is: its area, the page listed in the navigation and, on a
 * page below that one, its own title. Worked out from the address, so every
 * page has one without asking for it.
 */
function PageBreadcrumb({ title }: { title: ReactNode }) {
  const pathname = useLocation({ select: (location) => location.pathname });
  const place = placeOf(pathname);
  const below = place !== null && pathname !== place.item.to;

  return (
    <Breadcrumb>
      <BreadcrumbList>
        {place ? (
          <>
            <BreadcrumbItem>
              <BreadcrumbLink render={<Link to={place.section.items[0]!.to} />}>
                {place.section.title}
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
          </>
        ) : null}
        {place && below ? (
          <>
            <BreadcrumbItem>
              <BreadcrumbLink render={<Link to={place.item.to} />}>
                {place.item.title}
              </BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator />
          </>
        ) : null}
        <BreadcrumbItem>
          <BreadcrumbPage>
            {place && !below ? place.item.title : title}
          </BreadcrumbPage>
        </BreadcrumbItem>
      </BreadcrumbList>
    </Breadcrumb>
  );
}

/**
 * The standard page frame. Its heading is the same on every page: the
 * breadcrumb, then the title and description on one side and the page's
 * actions on the other; the content follows.
 */
export function Page({
  title,
  description,
  actions,
  freshness,
  children,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  /** Buttons that act on the whole page, placed opposite the title. */
  actions?: ReactNode;
  /**
   * A dashboard's `freshness`: the heading then says how old the data is and
   * offers "Refresh now", and what could not be read is listed beneath it.
   */
  freshness?: Array<Freshness>;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "mx-auto flex w-full max-w-5xl flex-col gap-6 p-4 md:p-8",
        className
      )}
    >
      <header className="flex flex-col gap-3">
        <PageBreadcrumb title={title} />
        <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-4">
          <div className="min-w-0 flex-1 basis-80 space-y-1">
            <h1 className="text-heading text-2xl font-semibold text-balance">
              {title}
            </h1>
            {description ? (
              <p className="text-muted-foreground max-w-prose text-sm text-pretty">
                {description}
              </p>
            ) : null}
          </div>
          {actions || freshness ? (
            <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2">
              {freshness ? <FreshnessStatus freshness={freshness} /> : null}
              {actions}
            </div>
          ) : null}
        </div>
      </header>
      {freshness ? <FreshnessProblems freshness={freshness} /> : null}
      {children}
    </div>
  );
}
