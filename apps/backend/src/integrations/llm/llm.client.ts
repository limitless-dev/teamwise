import { z } from "zod";

import type { SystemConfig } from "../../config/config";
import { IntegrationHttp } from "../http/integration-http";

export const llmModelListSchema = z.object({
  data: z.array(
    // Loose: a gateway that says how much a model can read does so in a
    // field of its own choosing (`reportedWindow` knows the usual names).
    z.looseObject({
      id: z.string(),
      owned_by: z.string().nullish(),
    })
  ),
});
export type LlmModelList = z.infer<typeof llmModelListSchema>;

export type LlmToolCall = {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
};

/** One turn of an OpenAI-style conversation. */
export type LlmMessage =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: LlmToolCall[] }
  | { role: "tool"; tool_call_id: string; content: string };

/** A function the model may ask teamwise to run. */
export type LlmTool = {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
};

export const llmChatSchema = z.object({
  model: z.string().nullish(),
  choices: z
    .array(
      z.object({
        finish_reason: z.string().nullish(),
        message: z.object({
          content: z.string().nullish(),
          tool_calls: z
            .array(
              z.object({
                id: z.string(),
                function: z.object({
                  name: z.string(),
                  arguments: z.string(),
                }),
              })
            )
            .nullish(),
        }),
      })
    )
    .min(1),
  usage: z
    .object({
      prompt_tokens: z.number().nullish(),
      completion_tokens: z.number().nullish(),
    })
    .nullish(),
});
export type LlmChat = z.infer<typeof llmChatSchema>;

export type LlmClientOptions = SystemConfig & {
  timeoutMs: number;
  fetch?: typeof fetch;
};

/**
 * The company's OpenAI-compatible LLM gateway. The base URL includes the
 * version segment (…/v1). Text only: the gateway's models do not read images.
 */
export class LlmClient {
  readonly http: IntegrationHttp;

  private readonly timeoutMs: number;

  constructor(options: LlmClientOptions) {
    this.timeoutMs = options.timeoutMs;
    this.http = new IntegrationHttp({
      system: "llm",
      baseUrl: options.baseUrl,
      authHeaders: options.token
        ? { Authorization: `Bearer ${options.token}` }
        : null,
      timeoutMs: options.timeoutMs,
      fetch: options.fetch,
    });
  }

  listModels() {
    return this.http.request({ path: "/models", schema: llmModelListSchema });
  }

  /** One chat completion. Not streamed: answers are short. */
  chat(options: {
    model: string;
    messages: LlmMessage[];
    tools?: LlmTool[];
    temperature?: number;
    maxTokens?: number;
  }) {
    return this.http.request({
      method: "POST",
      path: "/chat/completions",
      body: {
        model: options.model,
        messages: options.messages,
        temperature: options.temperature ?? 0.2,
        max_tokens: options.maxTokens,
        ...(options.tools && options.tools.length > 0
          ? { tools: options.tools, tool_choice: "auto" }
          : {}),
      },
      schema: llmChatSchema,
      // A completion takes far longer than a read from Jira or GitLab.
      timeoutMs: Math.max(this.timeoutMs, 120_000),
    });
  }
}
