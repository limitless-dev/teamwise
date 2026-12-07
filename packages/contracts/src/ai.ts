import { z } from "zod";

import { timestampSchema } from "./common";
import { findingIssueDraftSchema } from "./insights";
import { actionTargetSchema } from "./issues";
import { personRefSchema } from "./merge-requests";

export const aiStatusSchema = z.object({
  /** False when the gateway's address or key is missing from .env. */
  configured: z.boolean(),
  /** The model in use: the chosen one, else the gateway default. */
  model: z.string().nullable(),
  /** Models the gateway offers. Empty when it could not be asked. */
  models: z.array(z.string()),
  problem: z.string().nullable(),
});
export type AiStatus = z.infer<typeof aiStatusSchema>;

export const aiNoteKindSchema = z.enum([
  "briefing",
  "sprint_risks",
  "merge_request_summary",
  "debt_order",
  "handover",
  "onboarding",
]);
export type AiNoteKind = z.infer<typeof aiNoteKindSchema>;

/**
 * An issue or Merge Request that a model's text names and teamwise has
 * collected. A name the model made up has no entry, so it is not a link.
 */
export const aiReferenceSchema = z.object({
  /** As written in the text, e.g. "ATLAS-143" or "atlas/backend!318". */
  text: z.string(),
  url: z.string(),
  /** The issue's summary or the Merge Request's title. */
  title: z.string().nullable(),
});
export type AiReference = z.infer<typeof aiReferenceSchema>;

/** Text a model wrote. Always a draft or a summary: never sent anywhere. */
export const aiNoteSchema = z.object({
  id: z.string(),
  kind: aiNoteKindSchema,
  subject: z.string(),
  model: z.string(),
  /** Simple Markdown: an opening sentence, headings, bullets, bold. */
  content: z.string(),
  /** What the content names that can be opened in Jira or GitLab. */
  references: z.array(aiReferenceSchema),
  createdAt: timestampSchema,
  /** Whose tokens teamwise ran with when it was written. Null: not known. */
  ranBy: personRefSchema.nullable(),
  /**
   * True when the data it was written from has changed since. For a Merge
   * Request summary: its source branch has commits the summary never saw.
   */
  outdated: z.boolean(),
});
export type AiNote = z.infer<typeof aiNoteSchema>;

export const aiNoteResponseSchema = z.object({ note: aiNoteSchema.nullable() });

export const mergeRequestSummaryInputSchema = z.object({
  gitlabProjectId: z.number().int(),
  iid: z.number().int(),
  /** Write it again even when a summary of the same changes exists. */
  regenerate: z.boolean().default(false),
});
export type MergeRequestSummaryInput = z.input<
  typeof mergeRequestSummaryInputSchema
>;

/** Every summary written of one Merge Request, the newest first. */
export const mergeRequestSummaryRunsSchema = z.object({
  runs: z.array(aiNoteSchema),
});
export type MergeRequestSummaryRuns = z.infer<
  typeof mergeRequestSummaryRunsSchema
>;

/** Where the summaries of one Merge Request stand, for its row in a list. */
export const mergeRequestSummaryStateSchema = z.object({
  /** The Merge Request, e.g. "atlas/backend!318". */
  reference: z.string(),
  /** How many times it was summarised. At least one. */
  runs: z.number().int(),
  latest: aiNoteSchema.pick({
    model: true,
    createdAt: true,
    ranBy: true,
    outdated: true,
  }),
});
export type MergeRequestSummaryState = z.infer<
  typeof mergeRequestSummaryStateSchema
>;

export const mergeRequestSummaryStatesSchema = z.object({
  summaries: z.array(mergeRequestSummaryStateSchema),
});
export type MergeRequestSummaryStates = z.infer<
  typeof mergeRequestSummaryStatesSchema
>;

export const sprintRisksInputSchema = z.object({
  projectId: z.uuid(),
  regenerate: z.boolean().default(false),
});
export type SprintRisksInput = z.input<typeof sprintRisksInputSchema>;

export const debtOrderInputSchema = z.object({ repositoryId: z.uuid() });
export type DebtOrderInput = z.infer<typeof debtOrderInputSchema>;

export const handoverInputSchema = z.object({ memberId: z.uuid() });
export type HandoverInput = z.infer<typeof handoverInputSchema>;

export const onboardingInputSchema = z.object({
  repositoryId: z.uuid(),
  area: z.string().trim().min(1).max(80),
});
export type OnboardingInput = z.infer<typeof onboardingInputSchema>;

export const askMessageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string().trim().min(1).max(8000),
});
export type AskMessage = z.infer<typeof askMessageSchema>;

export const askInputSchema = z.object({
  /** The conversation so far, ending with the question being asked. */
  messages: z.array(askMessageSchema).min(1).max(30),
  /**
   * The web app's own name for the conversation, so the answer under way is
   * found again by whoever comes back to it.
   */
  conversation: z.string().trim().min(1).max(64).default("only"),
});
export type AskInput = z.input<typeof askInputSchema>;

export const askAnswerSchema = z.object({
  /** Simple Markdown, as in a note. */
  content: z.string(),
  references: z.array(aiReferenceSchema),
  model: z.string(),
  /** Which data sets the model looked up to answer. */
  consulted: z.array(z.string()),
});
export type AskAnswer = z.infer<typeof askAnswerSchema>;

export const draftCommentInputSchema = z.object({
  target: actionTargetSchema,
  /** What the comment should say, in the lead's own words. */
  intent: z
    .string()
    .trim()
    .min(1, "Say what the comment should get across")
    .max(2000),
});
export type DraftCommentInput = z.infer<typeof draftCommentInputSchema>;

export const draftCommentSchema = z.object({
  body: z.string(),
  model: z.string(),
});
export type DraftComment = z.infer<typeof draftCommentSchema>;

// ── Writings: a model at work, watched ───────────────────────────────────────

export const writingKindSchema = z.enum([
  ...aiNoteKindSchema.options,
  "ask",
  "draft_comment",
  "draft_finding_issue",
]);
export type WritingKind = z.infer<typeof writingKindSchema>;

/** Something teamwise or the model did on the way to the text. */
export const writingStepSchema = z.object({
  /** In words for the screen, e.g. "glm-5.3 is thinking". */
  label: z.string(),
  at: timestampSchema,
});
export type WritingStep = z.infer<typeof writingStepSchema>;

/**
 * One asking of a model, from the click until the text is there or the model
 * failed. It goes on in the backend whatever screen is open, so a screen
 * that comes back to it finds it under way, and one asking of the same kind
 * about the same subject is all there is at a time.
 */
export const writingSchema = z.object({
  id: z.string(),
  kind: writingKindSchema,
  /**
   * What it is about, as the web app can name it before anything is read:
   * a Project, Repository or Member id, "<GitLab project id>!<iid>" for a
   * Merge Request, an issue key, a Finding's key, a conversation.
   */
  subject: z.string(),
  status: z.enum(["writing", "done", "failed"]),
  startedAt: timestampSchema,
  endedAt: timestampSchema.nullable(),
  /** Null until teamwise knows which model it is asking. */
  model: z.string().nullable(),
  /** What was done so far, in order; the last one is under way. */
  steps: z.array(writingStepSchema),
  /** The end of what the model thought before answering, when it says. */
  thinking: z.string(),
  /** The answer as far as it is written. */
  text: z.string(),
  /** Why it failed, in words for the screen. */
  error: z.string().nullable(),
  /** What came of it, by kind: a note, an answer, or a draft. */
  note: aiNoteSchema.nullable(),
  answer: askAnswerSchema.nullable(),
  comment: draftCommentSchema.nullable(),
  issue: findingIssueDraftSchema.nullable(),
});
export type Writing = z.infer<typeof writingSchema>;

/** What asking for a text answers with: the Writing that will produce it. */
export const writingResponseSchema = z.object({ writing: writingSchema });
export type WritingResponse = z.infer<typeof writingResponseSchema>;

/** Every Writing under way, and those that ended lately. */
export const writingsSchema = z.object({ writings: z.array(writingSchema) });
export type Writings = z.infer<typeof writingsSchema>;
