import { IntegrationError } from "../../integrations/http/integration-error";

/**
 * How much a model can read at once, in tokens, and how teamwise knows:
 * the gateway's model list said so, the gateway refused a request as too
 * long, LLM_CONTEXT_TOKENS says so, or nothing does and it is assumed.
 */
export type ContextWindow = {
  tokens: number;
  source: "gateway" | "learned" | "configured" | "assumed";
};

/** Used for a model nothing describes: small enough for any current model. */
export const ASSUMED_WINDOW_TOKENS = 32_000;

/**
 * The names gateways give a model's context window in their model list.
 * OpenAI's own list has none; OpenRouter, vLLM, Groq, Mistral and LiteLLM
 * each add one of these.
 */
const WINDOW_FIELDS = [
  "context_length",
  "context_window",
  "max_model_len",
  "max_context_length",
  "max_input_tokens",
  "context_size",
];

const tokenCount = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) && value >= 1_000
    ? Math.floor(value)
    : null;

/** The context window a model-list entry states, when it states one. */
export function reportedWindow(model: Record<string, unknown>): number | null {
  const info = model.model_info;
  const holders = [
    model,
    ...(typeof info === "object" && info !== null
      ? [info as Record<string, unknown>]
      : []),
  ];
  for (const holder of holders) {
    for (const field of WINDOW_FIELDS) {
      const tokens = tokenCount(holder[field]);
      if (tokens !== null) return tokens;
    }
  }
  return null;
}

const TOO_LONG =
  /context[ _]length|context[ _]window|too many tokens|prompt is too long|reduce the length|maximum .{0,40}tokens|input .{0,20}too long/i;
const STATED_LIMIT =
  /(?:maximum context length|context (?:window|length)(?: limit)?) (?:is|of) ([\d,]+)/i;

/**
 * Whether the gateway refused a request because it was longer than the model
 * can read, and the limit it named when it named one.
 */
export function overflow(error: unknown): { limit: number | null } | null {
  if (!(error instanceof IntegrationError) || error.system !== "llm") {
    return null;
  }
  if (![400, 413, 422].includes(error.httpStatus ?? 0)) return null;
  const detail = error.detail ?? "";
  if (error.httpStatus !== 413 && !TOO_LONG.test(detail)) return null;
  const stated = STATED_LIMIT.exec(detail)?.[1];
  return {
    limit: stated ? tokenCount(Number(stated.replace(/,/g, ""))) : null,
  };
}

/** The window to try after a refusal: the limit it named, else a smaller one. */
export function shrunk(
  current: number,
  refused: { limit: number | null }
): number {
  return refused.limit !== null && refused.limit < current
    ? refused.limit
    : Math.floor(current * 0.6);
}

/**
 * Code runs at three to four characters a token; three keeps a margin for
 * the tokenizer teamwise knows nothing about.
 */
const CHARS_PER_TOKEN = 3;
/** The most room teamwise ever asks for an answer, whatever was needed. */
export const MOST_ANSWER_TOKENS = 16_000;
/** How many times roomier the next try is when an answer ran out of room. */
const ROOM_STEP = 4;

/**
 * The room to ask for after an answer ran out of it, or null when it had the
 * most teamwise gives. A reasoning model thinks inside the same room it
 * answers in, so a long sprint can use all of it before the first word.
 */
export function moreRoom(answerTokens: number): number | null {
  return answerTokens >= MOST_ANSWER_TOKENS
    ? null
    : Math.min(MOST_ANSWER_TOKENS, answerTokens * ROOM_STEP);
}

/** The instructions and the frame around the material. */
const OVERHEAD_TOKENS = 2_000;
/** Past this a review reads worse and takes minutes, whatever the model allows. */
const MOST_INPUT_CHARS = 600_000;

/**
 * How a Merge Request review divides a model's window: room for the answer
 * (a reasoning model spends part of it thinking) and the rest, in
 * characters, for what teamwise sends.
 */
export function reviewBudget(windowTokens: number): {
  answerTokens: number;
  inputChars: number;
} {
  const answerTokens = Math.min(
    4_000,
    Math.max(1_500, Math.round(windowTokens * 0.08))
  );
  const inputChars =
    (windowTokens - answerTokens - OVERHEAD_TOKENS) * CHARS_PER_TOKEN;
  return {
    answerTokens,
    inputChars: Math.min(MOST_INPUT_CHARS, Math.max(6_000, inputChars)),
  };
}
