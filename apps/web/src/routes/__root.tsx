import { createRootRouteWithContext, Outlet } from "@tanstack/react-router";

import { SidebarInset, SidebarProvider, SidebarTrigger } from "@teamwise/ui";

import type { RouterContext } from "@/lib/router-context";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { ModeBadge } from "@/components/layout/mode-badge";
import { ThemeToggle } from "@/components/layout/theme-toggle";

function AppLayout() {
  return (
    <SidebarProvider defaultOpen>
      <AppSidebar />
      <SidebarInset className="min-w-0">
        <header className="bg-sidebar sticky top-0 z-10 flex h-12 shrink-0 items-center gap-2 border-b px-4">
          <SidebarTrigger className="-ms-1.5" />
          <div className="ms-auto flex items-center gap-2">
            <ModeBadge />
            <ThemeToggle />
          </div>
        </header>
        <Outlet />
      </SidebarInset>
    </SidebarProvider>
  );
}

export const Route = createRootRouteWithContext<RouterContext>()({
  component: AppLayout,
});
