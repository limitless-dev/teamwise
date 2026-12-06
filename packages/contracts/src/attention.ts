import { z } from "zod";

import { integrationSystemSchema } from "./app-info";
import { idSchema, timestampSchema } from "./common";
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
  // An Insight pressing enough to act on now.
  "orphaned_area",
]);
export type AttentionKind = z.infer<typeof attentionKindSchema>;

export const attentionScopeSchema = z.enum(["personal", "team"]);
export type AttentionScope = z.infer<typeof attentionScopeSchema>;

/**
 * How soon an item wants the lead. "first": someone is waiting on the lead,
 * or something is broken or blocked. "next": work that is slowing down, or
 * the lead's own that is pressing. "later": the lead's own, nobody waiting.
 */
export const attentionPrioritySchema = z.enum(["first", "next", "later"]);
export type AttentionPriority = z.infer<typeof attentionPrioritySchema>;

export const attentionItemSchema = z.object({
  /** Stable across refreshes, so a dismissal sticks. */
  key: z.string(),
  kind: attentionKindSchema,
  scope: attentionScopeSchema,
  priority: attentionPrioritySchema,
  /**
   * What the item is about. Items that share a subject are several reasons
   * to look at the same issue or Merge Request, and are shown as one row.
   */
  subject: z.string(),
  system: integrationSystemSchema,
  title: z.string(),
  /**
   * Why it is listed, or an excerpt of what was said. It leaves out the
   * person and the date, which have fields of their own.
   */
  detail: z.string().nullable(),
  /** Where it lives, e.g. "atlas/backend!318" or "ATLAS-143". */
  reference: z.string().nullable(),
  url: z.string().nullable(),
  projectName: z.string().nullable(),
  /** The Repository it is about, when it is about one teamwise follows. */
  repositoryId: idSchema.nullable(),
  /** Who caused it, when there is someone. */
  actor: z.string().nullable(),
  occurredAt: timestampSchema.nullable(),
  dismissed: z.boolean(),
  /** Present when a write action can be aimed at it. */
  target: actionTargetSchema.nullable(),
});
export type AttentionItem = z.infer<typeof attentionItemSchema>;

export const attentionViewSchema = z.object({
  /** Most pressing first: by priority, then kind, then longest waiting. */
  items: z.array(attentionItemSchema),
  counts: z.object({
    /** Subjects with a "first" item that is not dismissed. */
    first: z.number().int(),
    personal: z.number().int(),
    team: z.number().int(),
    dismissed: z.number().int(),
  }),
  freshness: z.array(freshnessSchema),
});
export type AttentionView = z.infer<typeof attentionViewSchema>;
