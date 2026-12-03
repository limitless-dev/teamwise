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

export const useSummariseMergeRequest = () =>
  useMutation({
    mutationFn: async (input: {
      gitlabProjectId: number;
      iid: number;
      regenerate?: boolean;
    }) =>
      (
        await apiClient.post<{ note: AiNote }>(
          "/ai/merge-request-summary",
          input
        )
      ).data.note,
  });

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
