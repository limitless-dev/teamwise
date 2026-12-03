import { z } from "zod";

import { integrationSystemSchema } from "./app-info";
import { timestampSchema } from "./common";
import { actionTargetSchema } from "./issues";
import { freshnessSchema } from "./refresh";

export const attentionKindSchema = z.enum([
  // Personal: aimed at the team lead.
  "review_requested",
  "mention",
  "todo",
  "assigned_issue",
  "my_merge_request",
  // Team: something in a Project the lead is responsible for.
  "pipeline_failed",
  "stale_merge_request",
  "stalled_issue",
  "blocked_issue",
  "unassigned_issue",
  "vulnerability",
]);
export type AttentionKind = z.infer<typeof attentionKindSchema>;

export const attentionScopeSchema = z.enum(["personal", "team"]);
export type AttentionScope = z.infer<typeof attentionScopeSchema>;

export const attentionItemSchema = z.object({
  /** Stable across refreshes, so a dismissal sticks. */
  key: z.string(),
  kind: attentionKindSchema,
  scope: attentionScopeSchema,
  system: integrationSystemSchema,
  title: z.string(),
  /** Why it is listed, or an excerpt of what was said. */
  detail: z.string().nullable(),
  /** Where it lives, e.g. "atlas/backend!318" or "ATLAS-143". */
  reference: z.string().nullable(),
  url: z.string().nullable(),
  projectName: z.string().nullable(),
  /** Who caused it, when there is someone. */
  actor: z.string().nullable(),
  occurredAt: timestampSchema.nullable(),
  dismissed: z.boolean(),
  /** Present when a write action can be aimed at it. */
  target: actionTargetSchema.nullable(),
});
export type AttentionItem = z.infer<typeof attentionItemSchema>;

export const attentionViewSchema = z.object({
  items: z.array(attentionItemSchema),
  counts: z.object({
    personal: z.number().int(),
    team: z.number().int(),
    dismissed: z.number().int(),
  }),
  freshness: z.array(freshnessSchema),
});
export type AttentionView = z.infer<typeof attentionViewSchema>;
