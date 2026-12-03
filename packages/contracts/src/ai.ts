import { z } from "zod";

import { timestampSchema } from "./common";
import { actionTargetSchema } from "./issues";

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
]);
export type AiNoteKind = z.infer<typeof aiNoteKindSchema>;

/** Text a model wrote. Always a draft or a summary: never sent anywhere. */
export const aiNoteSchema = z.object({
  kind: aiNoteKindSchema,
  subject: z.string(),
  model: z.string(),
  content: z.string(),
  createdAt: timestampSchema,
  /** True when the data it was written from has changed since. */
  outdated: z.boolean(),
});
export type AiNote = z.infer<typeof aiNoteSchema>;

export const aiNoteResponseSchema = z.object({ note: aiNoteSchema.nullable() });

export const mergeRequestSummaryInputSchema = z.object({
  gitlabProjectId: z.number().int(),
  iid: z.number().int(),
  /** Write it again even when a summary of the same revision exists. */
  regenerate: z.boolean().default(false),
});
export type MergeRequestSummaryInput = z.input<
  typeof mergeRequestSummaryInputSchema
>;

export const sprintRisksInputSchema = z.object({
  projectId: z.uuid(),
  regenerate: z.boolean().default(false),
});
export type SprintRisksInput = z.input<typeof sprintRisksInputSchema>;

export const askMessageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string().trim().min(1).max(8000),
});
export type AskMessage = z.infer<typeof askMessageSchema>;

export const askInputSchema = z.object({
  /** The conversation so far, ending with the question being asked. */
  messages: z.array(askMessageSchema).min(1).max(30),
});
export type AskInput = z.infer<typeof askInputSchema>;

export const askAnswerSchema = z.object({
  content: z.string(),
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
