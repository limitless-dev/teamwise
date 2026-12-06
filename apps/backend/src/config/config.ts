import path from "node:path";
import { z } from "zod";

import type { IntegrationMode } from "@teamwise/contracts";

/** Blank and missing mean the same thing in a .env file. */
const blankAsUndefined = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

const optionalString = z.preprocess(
  blankAsUndefined,
  z.string().trim().optional()
);

const optionalBaseUrl = z.preprocess(
  blankAsUndefined,
  z
    .url({ protocol: /^https?$/ })
    .transform((url) => url.replace(/\/+$/, ""))
    .optional()
);

const port = z.coerce.number().int().min(1).max(65535);

const envSchema = z.object({
  NODE_ENV: z.preprocess(
    blankAsUndefined,
    z.enum(["development", "production", "test"]).default("development")
  ),
  APP_NAME: z.preprocess(blankAsUndefined, z.string().default("Teamwise")),
  APP_PORT: z.preprocess(blankAsUndefined, port.default(4100)),
  APP_LOG_LEVEL: z.preprocess(
    blankAsUndefined,
    z.enum(["error", "warn", "log", "debug", "verbose"]).default("log")
  ),
  APP_CORS_ORIGIN: z.preprocess(
    blankAsUndefined,
    z.string().default("http://localhost:5180")
  ),

  INTEGRATION_MODE: z.preprocess(
    blankAsUndefined,
    z.enum(["simulated", "live"]).default("simulated")
  ),
  INTEGRATION_TIMEOUT_SECONDS: z.preprocess(
    blankAsUndefined,
    z.coerce.number().int().min(1).max(300).default(20)
  ),
  JIRA_BASE_URL: optionalBaseUrl,
  JIRA_TOKEN: optionalString,
  JIRA_QA_FIELD: optionalString,
  GITLAB_BASE_URL: optionalBaseUrl,
  GITLAB_TOKEN: optionalString,
  LLM_BASE_URL: optionalBaseUrl,
  LLM_API_KEY: optionalString,
  LLM_DEFAULT_MODEL: optionalString,
  LLM_CONTEXT_TOKENS: z.preprocess(
    blankAsUndefined,
    z.coerce.number().int().min(4_000).optional()
  ),
  DATA_DIR: optionalString,
  POLLING_ENABLED: z.preprocess(
    blankAsUndefined,
    z.enum(["true", "false"]).default("true")
  ),

  DATABASE_URL: optionalString,
  DATABASE_HOST: z.preprocess(
    blankAsUndefined,
    z.string().default("localhost")
  ),
  DATABASE_PORT: z.preprocess(blankAsUndefined, port.default(35432)),
  DATABASE_USERNAME: z.preprocess(
    blankAsUndefined,
    z.string().default("postgres")
  ),
  DATABASE_PASSWORD: z.preprocess(
    blankAsUndefined,
    z.string().default("postgres")
  ),
  DATABASE_NAME: z.preprocess(blankAsUndefined, z.string().default("teamwise")),

  REDIS_HOST: z.preprocess(blankAsUndefined, z.string().default("localhost")),
  REDIS_PORT: z.preprocess(blankAsUndefined, port.default(36379)),
  REDIS_PASSWORD: optionalString,
});

/** Where one external system lives and how to sign in to it. */
export type SystemConfig = {
  /** Null when the .env leaves it blank. */
  baseUrl: string | null;
  token: string | null;
};

export type AppConfig = {
  app: {
    name: string;
    nodeEnv: "development" | "production" | "test";
    port: number;
    logLevel: "error" | "warn" | "log" | "debug" | "verbose";
    corsOrigins: string[];
  };
  database: { url: string };
  redis: { host: string; port: number; password: string | null };
  /**
   * Where teamwise keeps what does not fit in the database: its clone of
   * each Repository (ADR 0003).
   */
  data: { dir: string };
  /** Off: nothing is collected on a schedule, only when asked. */
  polling: { enabled: boolean };
  integrations: {
    mode: IntegrationMode;
    timeoutMs: number;
    jira: SystemConfig;
    /**
     * The name or ID of the Jira field that holds an issue's QA, used when
     * teamwise recognises no field by its name. Null: there is no fallback.
     */
    jiraQaField: string | null;
    gitlab: SystemConfig;
    llm: SystemConfig & {
      defaultModel: string | null;
      /** A model's context window when the gateway does not state it. */
      contextTokens: number | null;
    };
  };
};

/** Tokens the built-in simulator accepts. Not secrets: they open nothing real. */
export const SIMULATOR_TOKENS = {
  jira: "sim-jira-token",
  gitlab: "sim-gitlab-token",
  llm: "sim-llm-key",
} as const;

export const SIMULATOR_DEFAULT_MODEL = "glm-5.3";

/** Base URLs of the built-in simulator, served by this same process. */
export function simulatorBaseUrls(origin: string) {
  return {
    jira: `${origin}/sim/jira`,
    gitlab: `${origin}/sim/gitlab`,
    llm: `${origin}/sim/llm/v1`,
  };
}

export class ConfigError extends Error {}

/**
 * Builds the typed configuration from environment variables. In simulated
 * mode the three external systems point at the built-in simulator, whatever
 * the .env says, so no real system can be reached by accident.
 */
export function loadConfig(env: NodeJS.ProcessEnv): AppConfig {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) {
    const problems = parsed.error.issues
      .map((issue) => `  ${issue.path.join(".")}: ${issue.message}`)
      .join("\n");
    throw new ConfigError(`The .env file has invalid values:\n${problems}`);
  }
  const e = parsed.data;

  const databaseUrl =
    e.DATABASE_URL ??
    `postgresql://${e.DATABASE_USERNAME}:${encodeURIComponent(e.DATABASE_PASSWORD)}@${e.DATABASE_HOST}:${e.DATABASE_PORT}/${e.DATABASE_NAME}`;

  const simulated = e.INTEGRATION_MODE === "simulated";
  const simulator = simulatorBaseUrls(`http://127.0.0.1:${e.APP_PORT}`);

  return {
    app: {
      name: e.APP_NAME,
      nodeEnv: e.NODE_ENV,
      port: e.APP_PORT,
      logLevel: e.APP_LOG_LEVEL,
      corsOrigins: e.APP_CORS_ORIGIN.split(",")
        .map((origin) => origin.trim())
        .filter(Boolean),
    },
    database: { url: databaseUrl },
    redis: {
      host: e.REDIS_HOST,
      port: e.REDIS_PORT,
      password: e.REDIS_PASSWORD ?? null,
    },
    // The backend runs from apps/backend, like the .env it is beside.
    data: { dir: path.resolve(e.DATA_DIR ?? "../../.data") },
    polling: { enabled: e.POLLING_ENABLED === "true" },
    integrations: {
      mode: e.INTEGRATION_MODE,
      timeoutMs: e.INTEGRATION_TIMEOUT_SECONDS * 1000,
      jira: simulated
        ? { baseUrl: simulator.jira, token: SIMULATOR_TOKENS.jira }
        : { baseUrl: e.JIRA_BASE_URL ?? null, token: e.JIRA_TOKEN ?? null },
      // The simulator's field is found by its name, as most will be.
      jiraQaField: simulated ? null : (e.JIRA_QA_FIELD ?? null),
      gitlab: simulated
        ? { baseUrl: simulator.gitlab, token: SIMULATOR_TOKENS.gitlab }
        : {
            baseUrl: e.GITLAB_BASE_URL ?? null,
            token: e.GITLAB_TOKEN ?? null,
          },
      llm: simulated
        ? {
            baseUrl: simulator.llm,
            token: SIMULATOR_TOKENS.llm,
            defaultModel: SIMULATOR_DEFAULT_MODEL,
            contextTokens: null,
          }
        : {
            baseUrl: e.LLM_BASE_URL ?? null,
            token: e.LLM_API_KEY ?? null,
            defaultModel: e.LLM_DEFAULT_MODEL ?? null,
            contextTokens: e.LLM_CONTEXT_TOKENS ?? null,
          },
    },
  };
}
