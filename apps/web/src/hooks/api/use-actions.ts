import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import type {
  ActionLogEntry,
  ActionResult,
  JiraBulkInput,
  JiraBulkOptions,
  JiraBulkResult,
  JiraIssueOptions,
  MergeRequestOptions,
} from "@teamwise/contracts";

import { apiClient } from "@/lib/api/client";

import { DASHBOARDS_KEY } from "./use-dashboards";

export const ACTIONS_KEY = ["actions"] as const;

type MergeRequestRef = { gitlabProjectId: number; iid: number };

const issuePath = (key: string) =>
  `/actions/jira/issues/${encodeURIComponent(key)}`;
const mergeRequestPath = ({ gitlabProjectId, iid }: MergeRequestRef) =>
  `/actions/gitlab/merge-requests/${gitlabProjectId}/${iid}`;

/** What can be done to an issue, read from Jira as the dialog opens. */
export const useIssueOptions = (key: string) =>
  useQuery(
    queryOptions({
      queryKey: [...ACTIONS_KEY, "issue", key],
      queryFn: async () =>
        (await apiClient.get<JiraIssueOptions>(issuePath(key))).data,
      staleTime: 0,
    })
  );

/**
 * Several issues as Jira has them now, with the status changes open to each.
 * Asked for only when a bulk change needs it: it is one request per issue.
 */
export const useBulkIssueOptions = (keys: Array<string>, enabled: boolean) =>
  useQuery(
    queryOptions({
      queryKey: [...ACTIONS_KEY, "issues", keys],
      queryFn: async () =>
        (
          await apiClient.post<JiraBulkOptions>("/actions/jira/bulk/options", {
            issueKeys: keys,
          })
        ).data.issues,
      staleTime: 0,
      enabled: enabled && keys.length > 0,
    })
  );

export const useMergeRequestOptions = (ref: MergeRequestRef) =>
  useQuery(
    queryOptions({
      queryKey: [...ACTIONS_KEY, "merge-request", ref.gitlabProjectId, ref.iid],
      queryFn: async () =>
        (await apiClient.get<MergeRequestOptions>(mergeRequestPath(ref))).data,
      staleTime: 0,
    })
  );

export const actionLogQueryOptions = () =>
  queryOptions({
    queryKey: [...ACTIONS_KEY, "log"],
    queryFn: async () =>
      (await apiClient.get<Array<ActionLogEntry>>("/actions/log")).data,
  });

export const useActionLog = () => useQuery(actionLogQueryOptions());

/** One write to Jira or GitLab. The screens re-read once it has gone through. */
function useAction<Input>(path: (input: Input) => string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: Input & { body?: unknown }) =>
      (await apiClient.post<ActionResult>(path(input), input.body ?? {})).data
        .entry,
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ACTIONS_KEY });
      // The backend re-collects after a write; give it a moment first.
      setTimeout(() => {
        void queryClient.invalidateQueries({ queryKey: DASHBOARDS_KEY });
      }, 1200);
    },
  });
}

/**
 * One change to several issues. It answers with what came of each, and a
 * refusal of one of them is in that answer, not an error.
 */
export function useBulkIssues() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: JiraBulkInput) =>
      (await apiClient.post<JiraBulkResult>("/actions/jira/bulk", input)).data
        .results,
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: ACTIONS_KEY });
      // A long list takes the backend longer to collect again.
      for (const wait of [1500, 5000]) {
        setTimeout(() => {
          void queryClient.invalidateQueries({ queryKey: DASHBOARDS_KEY });
        }, wait);
      }
    },
  });
}

export const useCommentOnIssue = () =>
  useAction<{ issueKey: string }>(
    ({ issueKey }) => `${issuePath(issueKey)}/comment`
  );
export const useTransitionIssue = () =>
  useAction<{ issueKey: string }>(
    ({ issueKey }) => `${issuePath(issueKey)}/transition`
  );
export const useAssignIssue = () =>
  useAction<{ issueKey: string }>(
    ({ issueKey }) => `${issuePath(issueKey)}/assign`
  );
export const useApproveMergeRequest = () =>
  useAction<MergeRequestRef>((ref) => `${mergeRequestPath(ref)}/approve`);
export const useCommentOnMergeRequest = () =>
  useAction<MergeRequestRef>((ref) => `${mergeRequestPath(ref)}/comment`);
