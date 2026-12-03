import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import type { Settings } from "@teamwise/contracts";

import { apiClient } from "@/lib/api/client";

const settingsKey = ["settings"] as const;

export const settingsQueryOptions = () =>
  queryOptions({
    queryKey: settingsKey,
    queryFn: async () => (await apiClient.get<Settings>("/settings")).data,
  });

export const useSettings = () => useQuery(settingsQueryOptions());

export function useSaveSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (settings: Settings) =>
      (await apiClient.put<Settings>("/settings", settings)).data,
    onSuccess: (settings) => {
      queryClient.setQueryData(settingsKey, settings);
    },
  });
}
