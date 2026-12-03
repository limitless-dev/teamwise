import { createRouter } from "@tanstack/react-router";

import { queryClient } from "@/config/query-client";
import {
  RouteError,
  RouteNotFound,
  RoutePending,
} from "@/components/layout/route-fallbacks";
import { routeTree } from "@/routeTree.gen";

export const router = createRouter({
  routeTree,
  defaultPreload: "intent",
  // The query cache decides freshness, not the router.
  defaultPreloadStaleTime: 0,
  scrollRestoration: true,
  defaultPendingComponent: RoutePending,
  defaultErrorComponent: RouteError,
  defaultNotFoundComponent: RouteNotFound,
  context: { queryClient },
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
