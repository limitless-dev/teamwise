import { z } from "zod";

import type { SystemConfig } from "../../config/config";
import { IntegrationError } from "../http/integration-error";
import {
  IntegrationHttp,
  type IntegrationResponse,
} from "../http/integration-http";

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

/**
 * One piece of a streamed completion. Loose where gateways differ: thinking
 * arrives as `reasoning_content` or as `reasoning`, the last piece of some
 * has no choice at all, and one that fails midway says so in `error`.
 */
export const llmChatPieceSchema = z.object({
  choices: z
    .array(
      z.object({
        finish_reason: z.string().nullish(),
        delta: z
          .object({
            content: z.string().nullish(),
            reasoning_content: z.string().nullish(),
            reasoning: z.string().nullish(),
            tool_calls: z
              .array(
                z.object({
                  index: z.number().nullish(),
                  id: z.string().nullish(),
                  function: z
                    .object({
                      name: z.string().nullish(),
                      arguments: z.string().nullish(),
                    })
                    .nullish(),
                })
              )
              .nullish(),
          })
          .nullish(),
      })
    )
    .nullish(),
  error: z.looseObject({ message: z.string().nullish() }).nullish(),
});

/** What a model produced since the last piece: thinking, or answer. */
export type LlmPiece = { thinking?: string; text?: string };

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

  /**
   * One chat completion. With `watch` the gateway is asked to stream it, and
   * `watch` is told each piece of thinking and of answer as it comes; the
   * completion answered with is the same as an unstreamed one either way. A
   * gateway that ignores the request to stream is not watched, only read.
   */
  async chat(options: {
    model: string;
    messages: LlmMessage[];
    tools?: LlmTool[];
    temperature?: number;
    maxTokens?: number;
    watch?: (piece: LlmPiece) => void;
  }): Promise<IntegrationResponse<LlmChat>> {
    const { watch } = options;
    const request = {
      method: "POST" as const,
      path: "/chat/completions",
      body: {
        model: options.model,
        messages: options.messages,
        temperature: options.temperature ?? 0.2,
        max_tokens: options.maxTokens,
        ...(options.tools && options.tools.length > 0
          ? { tools: options.tools, tool_choice: "auto" }
          : {}),
        ...(watch ? { stream: true } : {}),
      },
    };
    // A completion takes far longer than a read from Jira or GitLab.
    const timeoutMs = Math.max(this.timeoutMs, 120_000);
    if (!watch) {
      return this.http.request({
        ...request,
        schema: llmChatSchema,
        timeoutMs,
      });
    }

    const answer = await this.http.stream({
      ...request,
      piece: llmChatPieceSchema,
      whole: llmChatSchema,
      quietMs: timeoutMs,
    });
    const { httpStatus, headers, endpoint } = answer;
    if (!answer.streamed) {
      return { data: answer.data, httpStatus, headers, endpoint };
    }

    let content = "";
    let finish: string | null = null;
    let answered = false;
    const calls: Array<{ id: string; name: string; arguments: string }> = [];
    for await (const piece of answer.pieces) {
      if (piece.error) {
        throw new IntegrationError({
          system: "llm",
          kind: "server_error",
          message: "The LLM gateway broke off in the middle of the answer.",
          endpoint,
          httpStatus,
          detail: piece.error.message ?? null,
        });
      }
      const choice = piece.choices?.[0];
      if (!choice) continue;
      answered = true;
      finish = choice.finish_reason ?? finish;
      const delta = choice.delta;
      if (!delta) continue;
      const thinking = delta.reasoning_content ?? delta.reasoning;
      if (thinking) watch({ thinking });
      if (delta.content) {
        content += delta.content;
        watch({ text: delta.content });
      }
      for (const call of delta.tool_calls ?? []) {
        // A call arrives in pieces too: its name first, then its arguments.
        const at = call.index ?? calls.length - (call.id ? 0 : 1);
        const known = (calls[Math.max(0, at)] ??= {
          id: "",
          name: "",
          arguments: "",
        });
        known.id ||= call.id ?? "";
        known.name += call.function?.name ?? "";
        known.arguments += call.function?.arguments ?? "";
      }
    }
    if (!answered) {
      throw new IntegrationError({
        system: "llm",
        kind: "unexpected_shape",
        message: "The LLM gateway ended its answer without writing any of it.",
        endpoint,
        httpStatus,
      });
    }
    const toolCalls = calls
      .filter((call) => call.name)
      .map((call, index) => ({
        id: call.id || `call_${index}`,
        function: { name: call.name, arguments: call.arguments },
      }));
    return {
      data: {
        model: options.model,
        choices: [
          {
            finish_reason: finish,
            message: {
              content: content || null,
              tool_calls: toolCalls.length > 0 ? toolCalls : null,
            },
          },
        ],
      },
      httpStatus,
      headers,
      endpoint,
    };
  }
}
