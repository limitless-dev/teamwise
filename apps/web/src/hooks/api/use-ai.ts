import { queryOptions, useQuery } from "@tanstack/react-query";

import type {
  AiNote,
  AiStatus,
  AskMessage,
  DraftCommentInput,
  MergeRequestSummaryRuns,
  MergeRequestSummaryStates,
} from "@teamwise/contracts";

import { apiClient } from "@/lib/api/client";

import {
  AI_KEY,
  noteKey,
  SUMMARIES_KEY,
  summaryRunsKey,
  useAsking,
} from "./use-writings";

export const aiStatusQueryOptions = () =>
  queryOptions({
    queryKey: [...AI_KEY, "status"],
    queryFn: async () => (await apiClient.get<AiStatus>("/ai/status")).data,
    staleTime: 60_000,
  });

export const useAiStatus = () => useQuery(aiStatusQueryOptions());

type NoteResponse = { note: AiNote | null };

// Reading a note never calls the model. Asking for one (the `useWrite…`
// hooks) starts a Writing in the backend and follows it: see `useAsking`.

/** The briefing last written. */
export const useBriefing = () =>
  useQuery({
    queryKey: noteKey("briefing", "daily"),
    queryFn: async () =>
      (await apiClient.get<NoteResponse>("/ai/briefing")).data.note,
  });

export const useWriteBriefing = () =>
  useAsking("briefing", "daily", "/ai/briefing", () => undefined);

export const useSprintRisks = (projectId: string) =>
  useQuery({
    queryKey: noteKey("sprint_risks", projectId),
    queryFn: async () =>
      (await apiClient.get<NoteResponse>(`/ai/sprint-risks/${projectId}`)).data
        .note,
  });

export const useWriteSprintRisks = (projectId: string) =>
  useAsking("sprint_risks", projectId, "/ai/sprint-risks", () => ({
    projectId,
  }));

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
    queryKey: [...SUMMARIES_KEY, "all"],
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

/** A Merge Request as a Writing names it. */
export const summarySubject = ({ gitlabProjectId, iid }: SummaryTarget) =>
  `${gitlabProjectId}!${iid}`;

/** Every summary kept of one Merge Request, the newest first. */
export const useMergeRequestSummaryRuns = (
  target: SummaryTarget,
  enabled = true
) =>
  useQuery({
    queryKey: summaryRunsKey(summarySubject(target)),
    queryFn: async () =>
      (
        await apiClient.get<MergeRequestSummaryRuns>(
          `/ai/merge-request-summaries/${target.gitlabProjectId}/${target.iid}`
        )
      ).data.runs,
    enabled,
  });

/**
 * Has the model summarise a Merge Request. Without `regenerate` the backend
 * ends with the latest summary when the changes are the ones it was written
 * from, so the model is only asked when there is something new to read.
 */
export const useSummariseMergeRequest = ({
  gitlabProjectId,
  iid,
}: SummaryTarget) =>
  useAsking(
    "merge_request_summary",
    summarySubject({ gitlabProjectId, iid }),
    "/ai/merge-request-summary",
    (regenerate: boolean) => ({ gitlabProjectId, iid, regenerate })
  );

/**
 * An answer to the conversation so far. It is kept nowhere but in the
 * Writing, so whoever asked takes it from there (`useTaking`).
 */
export const useAsk = (conversation: string) =>
  useAsking("ask", conversation, "/ai/ask", (messages: Array<AskMessage>) => ({
    messages,
    conversation,
  }));

/** A draft comment on an issue or a Merge Request, taken like an answer. */
export const useDraftComment = (target: DraftCommentInput["target"]) =>
  useAsking(
    "draft_comment",
    target.type === "jira_issue" ? target.issueKey : target.reference,
    "/ai/draft-comment",
    (intent: string) => ({ target, intent })
  );

/** A model's order of a Repository's Findings. */
export const useDebtOrder = (repositoryId: string, enabled = true) =>
  useQuery({
    queryKey: noteKey("debt_order", repositoryId),
    queryFn: async () =>
      (await apiClient.get<NoteResponse>(`/ai/debt-order/${repositoryId}`)).data
        .note,
    enabled,
  });

export const useWriteDebtOrder = (repositoryId: string) =>
  useAsking("debt_order", repositoryId, "/ai/debt-order", () => ({
    repositoryId,
  }));

/** The handover plan last written for a Member. */
export const useHandover = (memberId: string, enabled = true) =>
  useQuery({
    queryKey: noteKey("handover", memberId),
    queryFn: async () =>
      (await apiClient.get<NoteResponse>(`/ai/handover/${memberId}`)).data.note,
    enabled,
  });

export const useWriteHandover = (memberId: string) =>
  useAsking("handover", memberId, "/ai/handover", () => ({ memberId }));

/** The guide last written to an Area. */
export const useOnboarding = (
  repositoryId: string,
  area: string,
  enabled = true
) =>
  useQuery({
    queryKey: noteKey("onboarding", `${repositoryId}:${area}`),
    queryFn: async () =>
      (
        await apiClient.get<NoteResponse>(`/ai/onboarding/${repositoryId}`, {
          params: { area },
        })
      ).data.note,
    enabled,
  });

export const useWriteOnboarding = (repositoryId: string, area: string) =>
  useAsking("onboarding", `${repositoryId}:${area}`, "/ai/onboarding", () => ({
    repositoryId,
    area,
  }));
