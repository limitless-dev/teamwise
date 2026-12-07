import { createRootRouteWithContext, Outlet } from "@tanstack/react-router";

import { NavShell, NavShellBody, NavShellMain } from "@teamwise/ui";

import type { RouterContext } from "@/lib/router-context";
import { useWritingsStream } from "@/hooks/api/use-writings";
import { AppHeader, AppNavDrawer } from "@/components/layout/app-nav";

function AppLayout() {
  // Here, so a model's writing is followed whichever screen is open.
  useWritingsStream();
  return (
    <NavShell storageKey="teamwise-nav-drawer">
      <AppNavDrawer />
      <NavShellBody>
        <AppHeader />
        <NavShellMain>
          <Outlet />
        </NavShellMain>
      </NavShellBody>
    </NavShell>
  );
}

export const Route = createRootRouteWithContext<RouterContext>()({
  component: AppLayout,
});
