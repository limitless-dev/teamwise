import { describe, expect, it } from "vitest";

import { IntegrationError } from "../../integrations/http/integration-error";
import {
  moreRoom,
  MOST_ANSWER_TOKENS,
  overflow,
  reportedWindow,
  reviewBudget,
  shrunk,
} from "./context-window";

const refusal = (detail: string, httpStatus = 400, system = "llm" as const) =>
  new IntegrationError({
    system,
    kind: "unexpected_status",
    message: "The LLM gateway answered with an unexpected status (400).",
    httpStatus,
    detail,
  });

describe("reportedWindow", () => {
  it("reads the context window under any of the names gateways use", () => {
    expect(reportedWindow({ id: "a", context_length: 128_000 })).toBe(128_000);
    expect(reportedWindow({ id: "a", max_model_len: 32_768 })).toBe(32_768);
    expect(
      reportedWindow({ id: "a", model_info: { max_input_tokens: 200_000 } })
    ).toBe(200_000);
  });

  it("is null when the gateway does not say, or says something unusable", () => {
    expect(reportedWindow({ id: "a", owned_by: "x" })).toBeNull();
    expect(reportedWindow({ id: "a", context_length: "large" })).toBeNull();
    expect(reportedWindow({ id: "a", context_length: 0 })).toBeNull();
  });
});

describe("overflow", () => {
  it("takes the limit from a refusal that names it", () => {
    expect(
      overflow(
        refusal(
          `{"error":{"message":"This model's maximum context length is 16000 tokens. However, you requested 21000 tokens.","code":"context_length_exceeded"}}`
        )
      )
    ).toEqual({ limit: 16_000 });
  });

  it("knows a refusal for length that names no limit", () => {
    expect(overflow(refusal("Prompt is too long for this model."))).toEqual({
      limit: null,
    });
    expect(overflow(refusal("", 413))).toEqual({ limit: null });
  });

  it("is not fooled by other failures", () => {
    expect(overflow(refusal("Unknown model glm-9."))).toBeNull();
    expect(overflow(refusal("context length", 500))).toBeNull();
    expect(overflow(new Error("context length"))).toBeNull();
  });
});

describe("shrunk", () => {
  it("goes to the named limit, or well below when none is named", () => {
    expect(shrunk(32_000, { limit: 16_000 })).toBe(16_000);
    expect(shrunk(32_000, { limit: null })).toBe(19_200);
    // A limit no smaller than what was tried explains nothing: shrink anyway.
    expect(shrunk(32_000, { limit: 32_000 })).toBe(19_200);
  });
});

describe("reviewBudget", () => {
  it("gives a larger model more to read and more room to answer", () => {
    const small = reviewBudget(8_000);
    const large = reviewBudget(128_000);
    expect(small.inputChars).toBeLessThan(large.inputChars);
    expect(small.answerTokens).toBeLessThan(large.answerTokens);
    // What is sent and what is answered both fit in the window.
    for (const [window, budget] of [
      [8_000, small],
      [128_000, large],
    ] as const) {
      expect(budget.inputChars / 3 + budget.answerTokens).toBeLessThan(window);
    }
  });
});

describe("moreRoom", () => {
  it("asks for several times the room, up to the most teamwise gives", () => {
    expect(moreRoom(900)).toBe(3_600);
    expect(moreRoom(3_600)).toBe(14_400);
    expect(moreRoom(14_400)).toBe(MOST_ANSWER_TOKENS);
    expect(moreRoom(MOST_ANSWER_TOKENS)).toBeNull();
  });
});
