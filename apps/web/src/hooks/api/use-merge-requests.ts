import { useQuery } from "@tanstack/react-query";

import type { MergeRequestComments } from "@teamwise/contracts";

import { apiClient } from "@/lib/api/client";

/**
 * What people wrote on one Merge Request. Unlike the list it is read from
 * GitLab when asked for, so it is as current as the moment it was opened.
 */
export const useMergeRequestComments = (
  { gitlabProjectId, iid }: { gitlabProjectId: number; iid: number },
  enabled = true
) =>
  useQuery({
    queryKey: ["merge-request-comments", gitlabProjectId, iid],
    queryFn: async () =>
      (
        await apiClient.get<MergeRequestComments>(
          `/merge-requests/${gitlabProjectId}/${iid}/comments`
        )
      ).data,
    staleTime: 30_000,
    enabled,
  });
