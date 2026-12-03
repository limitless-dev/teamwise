import { z } from "zod";

/**
 * simulated: Jira, GitLab and the LLM gateway are answered by the built-in
 * simulator. live: the real company systems are called.
 */
export const integrationModeSchema = z.enum(["simulated", "live"]);
export type IntegrationMode = z.infer<typeof integrationModeSchema>;

export const integrationSystemSchema = z.enum(["jira", "gitlab", "llm"]);
export type IntegrationSystem = z.infer<typeof integrationSystemSchema>;

const systemInfoSchema = z.object({
  /** True when a base URL and a token are both present. */
  configured: z.boolean(),
  /** Never includes credentials. Null when not configured. */
  baseUrl: z.string().nullable(),
});

export const appInfoSchema = z.object({
  name: z.string(),
  mode: integrationModeSchema,
  jira: systemInfoSchema,
  gitlab: systemInfoSchema,
  llm: systemInfoSchema.extend({ defaultModel: z.string().nullable() }),
});
export type AppInfo = z.infer<typeof appInfoSchema>;

/** Who the configured token belongs to on one system. */
export const systemIdentitySchema = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("ok"),
    username: z.string(),
    displayName: z.string(),
    /** Jira user key or GitLab numeric id, as a string. */
    externalId: z.string(),
    avatarUrl: z.string().nullable(),
  }),
  z.object({
    status: z.literal("unavailable"),
    reason: z.string(),
  }),
]);
export type SystemIdentity = z.infer<typeof systemIdentitySchema>;

/**
 * "Me": derived from whoever owns the tokens in .env, never stored, so any
 * teammate running their own copy sees their own work.
 */
export const identitySchema = z.object({
  jira: systemIdentitySchema,
  gitlab: systemIdentitySchema,
});
export type Identity = z.infer<typeof identitySchema>;

export const healthSchema = z.object({
  status: z.enum(["ok", "degraded"]),
  database: z.enum(["up", "down"]),
  redis: z.enum(["up", "down"]),
});
export type Health = z.infer<typeof healthSchema>;
