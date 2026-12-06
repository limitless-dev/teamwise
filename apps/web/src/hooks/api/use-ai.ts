import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";

import type {
  AiNote,
  AiStatus,
  AskAnswer,
  AskMessage,
  DraftComment,
  DraftCommentInput,
  MergeRequestSummaryRuns,
  MergeRequestSummaryStates,
} from "@teamwise/contracts";

import { apiClient } from "@/lib/api/client";

const AI_KEY = ["ai"] as const;

export const aiStatusQueryOptions = () =>
  queryOptions({
    queryKey: [...AI_KEY, "status"],
    queryFn: async () => (await apiClient.get<AiStatus>("/ai/status")).data,
    staleTime: 60_000,
  });

export const useAiStatus = () => useQuery(aiStatusQueryOptions());

type NoteResponse = { note: AiNote | null };

const briefingKey = [...AI_KEY, "briefing"] as const;
const risksKey = (projectId: string) =>
  [...AI_KEY, "sprint-risks", projectId] as const;

/** The briefing last written. Reading it never calls the model. */
export const useBriefing = () =>
  useQuery({
    queryKey: briefingKey,
    queryFn: async () =>
      (await apiClient.get<NoteResponse>("/ai/briefing")).data.note,
  });

export function useWriteBriefing() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () =>
      (await apiClient.post<NoteResponse>("/ai/briefing")).data.note,
    onSuccess: (note) => {
      queryClient.setQueryData(briefingKey, note);
    },
  });
}

export const useSprintRisks = (projectId: string) =>
  useQuery({
    queryKey: risksKey(projectId),
    queryFn: async () =>
      (await apiClient.get<NoteResponse>(`/ai/sprint-risks/${projectId}`)).data
        .note,
  });

export function useWriteSprintRisks(projectId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () =>
      (await apiClient.post<NoteResponse>("/ai/sprint-risks", { projectId }))
        .data.note,
    onSuccess: (note) => {
      queryClient.setQueryData(risksKey(projectId), note);
    },
  });
}

const summariesKey = [...AI_KEY, "merge-request-summaries"] as const;

const byReference = ({ summaries }: MergeRequestSummaryStates) =>
  new Map(summaries.map((summary) => [summary.reference, summary]));

/**
 * Which Merge Requests have been summarised, by reference, with how many
 * times and how the latest stands. Reading it never calls the model. It is
 * re-read as often as the dashboards, since a collection is what finds the
 * commits that put a summary behind.
 */
export const useMergeRequestSummaries = (enabled = true) =>
  useQuery({
    queryKey: [...summariesKey, "all"],
    queryFn: async () =>
      (
        await apiClient.get<MergeRequestSummaryStates>(
          "/ai/merge-request-summaries"
        )
      ).data,
    select: byReference,
    refetchInterval: 30_000,
    staleTime: 10_000,
    enabled,
  });

type SummaryTarget = { gitlabProjectId: number; iid: number };

/** Every summary kept of one Merge Request, the newest first. */
export const useMergeRequestSummaryRuns = (
  { gitlabProjectId, iid }: SummaryTarget,
  enabled = true
) =>
  useQuery({
    queryKey: [...summariesKey, gitlabProjectId, iid],
    queryFn: async () =>
      (
        await apiClient.get<MergeRequestSummaryRuns>(
          `/ai/merge-request-summaries/${gitlabProjectId}/${iid}`
        )
      ).data.runs,
    enabled,
  });

/**
 * Has the model summarise a Merge Request. Without `regenerate` the backend
 * returns the latest summary when the changes are the ones it was written
 * from, so the model is only asked when there is something new to read.
 */
export function useSummariseMergeRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: SummaryTarget & { regenerate?: boolean }) =>
      (
        await apiClient.post<{ note: AiNote }>(
          "/ai/merge-request-summary",
          input
        )
      ).data.note,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: summariesKey }),
  });
}

export const useAsk = () =>
  useMutation({
    mutationFn: async (messages: Array<AskMessage>) =>
      (await apiClient.post<AskAnswer>("/ai/ask", { messages })).data,
  });

export const useDraftComment = () =>
  useMutation({
    mutationFn: async (input: DraftCommentInput) =>
      (await apiClient.post<DraftComment>("/ai/draft-comment", input)).data,
  });

const debtOrderKey = (repositoryId: string) =>
  [...AI_KEY, "debt-order", repositoryId] as const;

/** A model's order of a Repository's Findings. Reading it never calls the model. */
export const useDebtOrder = (repositoryId: string, enabled = true) =>
  useQuery({
    queryKey: debtOrderKey(repositoryId),
    queryFn: async () =>
      (await apiClient.get<NoteResponse>(`/ai/debt-order/${repositoryId}`)).data
        .note,
    enabled,
  });

export function useWriteDebtOrder(repositoryId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () =>
      (await apiClient.post<NoteResponse>("/ai/debt-order", { repositoryId }))
        .data.note,
    onSuccess: (note) => {
      queryClient.setQueryData(debtOrderKey(repositoryId), note);
    },
  });
}

const handoverKey = (memberId: string) =>
  [...AI_KEY, "handover", memberId] as const;

/** The handover plan last written for a Member. Reading it never calls the model. */
export const useHandover = (memberId: string, enabled = true) =>
  useQuery({
    queryKey: handoverKey(memberId),
    queryFn: async () =>
      (await apiClient.get<NoteResponse>(`/ai/handover/${memberId}`)).data.note,
    enabled,
  });

export function useWriteHandover(memberId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () =>
      (await apiClient.post<NoteResponse>("/ai/handover", { memberId })).data
        .note,
    onSuccess: (note) => {
      queryClient.setQueryData(handoverKey(memberId), note);
    },
  });
}

const onboardingKey = (repositoryId: string, area: string) =>
  [...AI_KEY, "onboarding", repositoryId, area] as const;

/** The guide last written to an Area. Reading it never calls the model. */
export const useOnboarding = (
  repositoryId: string,
  area: string,
  enabled = true
) =>
  useQuery({
    queryKey: onboardingKey(repositoryId, area),
    queryFn: async () =>
      (
        await apiClient.get<NoteResponse>(`/ai/onboarding/${repositoryId}`, {
          params: { area },
        })
      ).data.note,
    enabled,
  });

export function useWriteOnboarding(repositoryId: string, area: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () =>
      (
        await apiClient.post<NoteResponse>("/ai/onboarding", {
          repositoryId,
          area,
        })
      ).data.note,
    onSuccess: (note) => {
      queryClient.setQueryData(onboardingKey(repositoryId, area), note);
    },
  });
}
