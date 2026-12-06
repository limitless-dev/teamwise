import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import type { ConnectionCheckReport } from "@teamwise/contracts";

import { apiClient } from "@/lib/api/client";

const latestKey = ["connection-check", "latest"] as const;

export const latestConnectionCheckQueryOptions = () =>
  queryOptions({
    queryKey: latestKey,
    queryFn: async () =>
      (
        await apiClient.get<{ report: ConnectionCheckReport | null }>(
          "/connection-check/latest"
        )
      ).data.report,
  });

export const useLatestConnectionCheck = () =>
  useQuery(latestConnectionCheckQueryOptions());

export function useRunConnectionCheck() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () =>
      (await apiClient.post<ConnectionCheckReport>("/connection-check/run"))
        .data,
    onSuccess: (report) => {
      queryClient.setQueryData(latestKey, report);
      // A passing sign-in may have changed who "me" is.
      void queryClient.invalidateQueries({ queryKey: ["identity"] });
      // What it could read is no longer "not confirmed".
      void queryClient.invalidateQueries({ queryKey: ["projects"] });
    },
  });
}
