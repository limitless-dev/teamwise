import { queryOptions, useQuery } from "@tanstack/react-query";

import type { AppInfo, Identity } from "@teamwise/contracts";

import { apiClient } from "@/lib/api/client";

export const appInfoQueryOptions = () =>
  queryOptions({
    queryKey: ["app-info"],
    queryFn: async () => (await apiClient.get<AppInfo>("/app-info")).data,
    // Fixed for the life of the backend process.
    staleTime: Infinity,
  });

export const useAppInfo = () => useQuery(appInfoQueryOptions());

export const identityQueryOptions = () =>
  queryOptions({
    queryKey: ["identity"],
    queryFn: async () => (await apiClient.get<Identity>("/identity")).data,
    staleTime: 5 * 60_000,
  });

export const useIdentity = () => useQuery(identityQueryOptions());
