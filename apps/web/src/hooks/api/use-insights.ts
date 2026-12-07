import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import type {
  AcceptFinding,
  AreasInput,
  AuthorSorting,
  AuthorsView,
  DebtView,
  FindingIssueInput,
  FindingIssueOptions,
  FindingIssueResult,
  KnowledgeView,
  RepositoryAreas,
} from "@teamwise/contracts";

import { apiClient } from "@/lib/api/client";
import { ACTIONS_KEY } from "@/hooks/api/use-actions";
import { DASHBOARDS_KEY } from "@/hooks/api/use-dashboards";
import { useAsking } from "@/hooks/api/use-writings";

// Under the dashboards' key: "Refresh now" re-reads these with the rest.
const INSIGHTS_KEY = [...DASHBOARDS_KEY, "insights"] as const;

export const debtQueryOptions = () =>
  queryOptions({
    queryKey: [...INSIGHTS_KEY, "debt"],
    queryFn: async () => (await apiClient.get<DebtView>("/insights/debt")).data,
    // The history of the code moves slowly; no need to ask every half minute.
    refetchInterval: 5 * 60_000,
    staleTime: 30_000,
  });
export const useDebt = () => useQuery(debtQueryOptions());

export const authorsQueryOptions = () =>
  queryOptions({
    queryKey: [...INSIGHTS_KEY, "authors"],
    queryFn: async () =>
      (await apiClient.get<AuthorsView>("/insights/authors")).data,
    staleTime: 30_000,
  });
export const useAuthors = () => useQuery(authorsQueryOptions());

export const areasQueryOptions = (repositoryId: string) =>
  queryOptions({
    queryKey: [...INSIGHTS_KEY, "areas", repositoryId],
    queryFn: async () =>
      (await apiClient.get<RepositoryAreas>(`/insights/areas/${repositoryId}`))
        .data,
  });
export const useAreas = (repositoryId: string) =>
  useQuery(areasQueryOptions(repositoryId));

function useInvalidateInsights() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: INSIGHTS_KEY });
}

/** Says what each Author is; "unsorted" takes it back. */
export function useSortAuthors() {
  const invalidate = useInvalidateInsights();
  return useMutation({
    mutationFn: async (authors: Array<AuthorSorting>) =>
      (await apiClient.put<AuthorsView>("/insights/authors", { authors })).data,
    onSettled: invalidate,
  });
}

/** The lead's own Areas of a Repository; none goes back to the proposal. */
export function useSaveAreas(repositoryId: string) {
  const invalidate = useInvalidateInsights();
  return useMutation({
    mutationFn: async (input: AreasInput) =>
      (
        await apiClient.put<RepositoryAreas>(
          `/insights/areas/${repositoryId}`,
          input
        )
      ).data,
    onSuccess: invalidate,
  });
}

export function useAcceptFinding() {
  const invalidate = useInvalidateInsights();
  return useMutation({
    mutationFn: async (input: AcceptFinding) => {
      await apiClient.post("/insights/findings/accept", input);
    },
    onSuccess: invalidate,
  });
}

export function useReopenFinding() {
  const invalidate = useInvalidateInsights();
  return useMutation({
    mutationFn: async (key: string) => {
      await apiClient.post("/insights/findings/reopen", { key });
    },
    onSuccess: invalidate,
  });
}

/** Read from Jira when the dialog opens: where the issue can go, and a draft. */
export const useFindingIssueOptions = (key: string) =>
  useQuery({
    queryKey: [...INSIGHTS_KEY, "issue-options", key],
    queryFn: async () =>
      (
        await apiClient.get<FindingIssueOptions>("/insights/findings/issue", {
          params: { key },
        })
      ).data,
    staleTime: 0,
    gcTime: 0,
  });

/** Creates the Jira issue; the Finding is tracked by it from then on. */
export function useCreateFindingIssue() {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateInsights();
  return useMutation({
    mutationFn: async (input: FindingIssueInput) =>
      (
        await apiClient.post<FindingIssueResult>(
          "/insights/findings/issue",
          input
        )
      ).data,
    onSettled: () => {
      void invalidate();
      // A refused create is in the record too.
      void queryClient.invalidateQueries({ queryKey: ACTIONS_KEY });
    },
  });
}

/** A model's wording of the issue for a Finding, taken like an answer. */
export const useDraftFindingIssue = (key: string) =>
  useAsking("draft_finding_issue", key, "/ai/draft-finding-issue", () => ({
    key,
  }));

/** Who knows which Area. With `without`, as if that Member had Left. */
export const knowledgeQueryOptions = (without: string | null = null) =>
  queryOptions({
    queryKey: [...INSIGHTS_KEY, "knowledge", without],
    queryFn: async () =>
      (
        await apiClient.get<KnowledgeView>("/insights/knowledge", {
          params: without ? { without } : undefined,
        })
      ).data,
    refetchInterval: 5 * 60_000,
    staleTime: 30_000,
  });
export const useKnowledge = (without: string | null = null) =>
  useQuery({
    ...knowledgeQueryOptions(without),
    // The figures stay on screen while the "what if" is worked out.
    placeholderData: (previous) => previous,
  });
