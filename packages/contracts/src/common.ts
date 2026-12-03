import { z } from "zod";

export const idSchema = z.uuid();

/** An ISO-8601 instant as sent over the wire. */
export const timestampSchema = z.iso.datetime({ offset: true });

/**
 * Trims the value and treats an empty string as "not given", so a cleared
 * form field and an omitted one mean the same thing.
 */
export const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((value) => (value ? value : null));

/** Shape of every error response the API sends. */
export const apiErrorSchema = z.object({
  statusCode: z.number().int(),
  message: z.string(),
  /** Machine-readable reason, when the client may want to branch on it. */
  code: z.string().optional(),
  /** Field-level problems for a rejected request body. */
  issues: z
    .array(z.object({ path: z.string(), message: z.string() }))
    .optional(),
});
export type ApiError = z.infer<typeof apiErrorSchema>;
