import { z } from "zod";

import { integrationSystemSchema } from "./app-info";
import { timestampSchema } from "./common";
import { integrationFailureKindSchema } from "./connection-check";
import { pollingKindSchema } from "./settings";

/** One part of a refresh that could not be read, while the rest could. */
export const collectionProblemSchema = z.object({
  system: integrationSystemSchema,
  /** What could not be read, e.g. "atlas/backend" or "Jira Source ATLAS". */
  subject: z.string(),
  message: z.string(),
  failureKind: integrationFailureKindSchema.nullable(),
});
export type CollectionProblem = z.infer<typeof collectionProblemSchema>;

/** How current one kind of collected data is. */
export const freshnessSchema = z.object({
  kind: pollingKindSchema,
  /** When the data on screen was collected. Null: never yet. */
  fetchedAt: timestampSchema.nullable(),
  /** True while a refresh of this kind is under way. */
  running: z.boolean(),
  intervalSeconds: z.number().int(),
  durationMs: z.number().int().nullable(),
  problems: z.array(collectionProblemSchema),
  /** Why the last refresh failed as a whole. Null when it worked. */
  lastError: z.string().nullable(),
});
export type Freshness = z.infer<typeof freshnessSchema>;

export const refreshStatusSchema = z.object({
  /**
   * running: refreshes happen on schedule. off: scheduling is switched off.
   * unavailable: the queue store (Redis) cannot be reached.
   */
  scheduler: z.enum(["running", "off", "unavailable"]),
  kinds: z.array(freshnessSchema),
});
export type RefreshStatus = z.infer<typeof refreshStatusSchema>;

export const refreshRequestSchema = z.object({
  /** Which kinds to refresh now. Omitted: all of them. */
  kinds: z.array(pollingKindSchema).optional(),
});
export type RefreshRequest = z.infer<typeof refreshRequestSchema>;
