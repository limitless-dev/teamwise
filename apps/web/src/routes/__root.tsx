import { createRootRouteWithContext, Outlet } from "@tanstack/react-router";

import { NavShell, NavShellBody, NavShellMain } from "@teamwise/ui";

import type { RouterContext } from "@/lib/router-context";
import { AppHeader, AppNavDrawer } from "@/components/layout/app-nav";

function AppLayout() {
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
