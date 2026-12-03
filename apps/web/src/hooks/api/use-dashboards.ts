import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import type {
  AttentionView,
  EnvironmentsView,
  MergeRequestsView,
  PollingKind,
  QualityView,
  RefreshStatus,
  ReleasesView,
  SprintsView,
  TimelineView,
} from "@teamwise/contracts";

import { apiClient } from "@/lib/api/client";

/** Everything under this key shows collected data and is re-read together. */
export const DASHBOARDS_KEY = ["dashboards"] as const;

/** The backend collects in the background; the screen re-reads this often. */
const REREAD_MS = 30_000;

const dashboard = <T>(name: string, path: string) =>
  queryOptions({
    queryKey: [...DASHBOARDS_KEY, name],
    queryFn: async () => (await apiClient.get<T>(path)).data,
    refetchInterval: REREAD_MS,
    staleTime: 10_000,
  });

export const attentionQueryOptions = () =>
  dashboard<AttentionView>("attention", "/attention");
export const environmentsQueryOptions = () =>
  dashboard<EnvironmentsView>("environments", "/environments");
export const mergeRequestsQueryOptions = () =>
  dashboard<MergeRequestsView>("merge-requests", "/merge-requests");
export const sprintsQueryOptions = () =>
  dashboard<SprintsView>("sprints", "/sprints");
export const releasesQueryOptions = () =>
  dashboard<ReleasesView>("releases", "/releases");
export const timelineQueryOptions = () =>
  dashboard<TimelineView>("timeline", "/timeline");
export const qualityQueryOptions = () =>
  dashboard<QualityView>("quality", "/quality");
export const refreshStatusQueryOptions = () =>
  dashboard<RefreshStatus>("refresh", "/refresh");

export const useAttention = () => useQuery(attentionQueryOptions());
export const useEnvironments = () => useQuery(environmentsQueryOptions());
export const useMergeRequests = () => useQuery(mergeRequestsQueryOptions());
export const useSprints = () => useQuery(sprintsQueryOptions());
export const useReleases = () => useQuery(releasesQueryOptions());
export const useTimeline = () => useQuery(timelineQueryOptions());
export const useQuality = () => useQuery(qualityQueryOptions());
export const useRefreshStatus = () => useQuery(refreshStatusQueryOptions());

/** Collects the given kinds now; resolves when the new data is stored. */
export function useRefreshNow() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (kinds?: Array<PollingKind>) =>
      (await apiClient.post<RefreshStatus>("/refresh", { kinds })).data,
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: DASHBOARDS_KEY }),
  });
}

/** Puts an attention item aside, or brings it back. */
export function useDismissal() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      key,
      dismissed,
    }: {
      key: string;
      dismissed: boolean;
    }) => {
      await apiClient.post(
        dismissed ? "/attention/dismissals" : "/attention/dismissals/remove",
        { key }
      );
    },
    onMutate: async ({ key, dismissed }) => {
      const queryKey = attentionQueryOptions().queryKey;
      await queryClient.cancelQueries({ queryKey });
      const before = queryClient.getQueryData(queryKey);
      if (before) {
        queryClient.setQueryData(queryKey, {
          ...before,
          items: before.items.map((item) =>
            item.key === key ? { ...item, dismissed } : item
          ),
        });
      }
      return { before };
    },
    onError: (_error, _variables, context) => {
      if (context?.before) {
        queryClient.setQueryData(
          attentionQueryOptions().queryKey,
          context.before
        );
      }
    },
    onSettled: () =>
      queryClient.invalidateQueries({
        queryKey: attentionQueryOptions().queryKey,
      }),
  });
}
