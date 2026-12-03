import type { ReactNode } from "react";

import { cn } from "@teamwise/ui";

/** The standard page frame: a title row with optional actions, then content. */
export function Page({
  title,
  description,
  actions,
  breadcrumb,
  children,
  className,
}: {
  title: ReactNode;
  /** A way back to the parent page, shown above the title. */
  breadcrumb?: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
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
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div className="min-w-0 space-y-1">
          {breadcrumb ? (
            <div className="-mt-2 mb-1 flex">{breadcrumb}</div>
          ) : null}
          <h1 className="text-heading text-2xl font-semibold text-balance">
            {title}
          </h1>
          {description ? (
            <p className="text-muted-foreground max-w-prose text-sm text-pretty">
              {description}
            </p>
          ) : null}
        </div>
        {actions ? (
          <div className="flex shrink-0 items-center gap-2">{actions}</div>
        ) : null}
      </div>
      {children}
    </div>
  );
}
