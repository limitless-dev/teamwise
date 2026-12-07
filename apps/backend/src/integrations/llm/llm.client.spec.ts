import { describe, expect, it } from "vitest";

import { IntegrationError } from "../http/integration-error";
import { LlmClient, type LlmPiece } from "./llm.client";

/** A gateway that answers every completion with the events given. */
function gateway(events: unknown[], contentType = "text/event-stream") {
  const bodies: Array<Record<string, unknown>> = [];
  const client = new LlmClient({
    baseUrl: "https://llm.test/v1",
    token: "key",
    timeoutMs: 1000,
    fetch: ((_input: unknown, init?: RequestInit) => {
      bodies.push(JSON.parse(String(init?.body)) as Record<string, unknown>);
      return Promise.resolve(
        new Response(
          contentType === "text/event-stream"
            ? [
                ...events.map((event) => `data: ${JSON.stringify(event)}\n\n`),
                "data: [DONE]\n\n",
              ].join("")
            : JSON.stringify(events[0]),
          { headers: { "content-type": contentType } }
        )
      );
    }) as typeof fetch,
  });
  return { client, bodies };
}

const piece = (
  delta: Record<string, unknown>,
  finish: string | null = null
) => ({
  choices: [{ index: 0, delta, finish_reason: finish }],
});

const ask = (client: LlmClient, watch?: (piece: LlmPiece) => void) =>
  client.chat({
    model: "glm-5.3",
    messages: [{ role: "user", content: "Hello" }],
    maxTokens: 100,
    watch,
  });

describe("LlmClient", () => {
  it("does not ask for a stream when nobody is watching", async () => {
    const { client, bodies } = gateway(
      [{ choices: [{ finish_reason: "stop", message: { content: "Hi." } }] }],
      "application/json"
    );

    const response = await ask(client);

    expect(bodies[0]).not.toHaveProperty("stream");
    expect(response.data.choices[0]!.message.content).toBe("Hi.");
  });

  it("tells whoever watches the thinking and the answer as they come, and answers with the whole", async () => {
    const { client, bodies } = gateway([
      piece({ role: "assistant" }),
      piece({ reasoning_content: "The lead " }),
      // Another gateway's name for the same thing.
      piece({ reasoning: "said hello." }),
      piece({ content: "Good " }),
      piece({ content: "morning." }),
      piece({}, "stop"),
      // Some gateways end with a piece that carries only the usage.
      { choices: [], usage: { completion_tokens: 4 } },
    ]);
    const heard: LlmPiece[] = [];

    const response = await ask(client, (said) => heard.push(said));

    expect(bodies[0]).toMatchObject({ stream: true, max_tokens: 100 });
    expect(heard).toEqual([
      { thinking: "The lead " },
      { thinking: "said hello." },
      { text: "Good " },
      { text: "morning." },
    ]);
    expect(response.data.choices[0]).toEqual({
      finish_reason: "stop",
      message: { content: "Good morning.", tool_calls: null },
    });
    expect(response.endpoint).toBe("POST /chat/completions");
  });

  it("puts a tool call back together from its pieces", async () => {
    const { client } = gateway([
      piece({
        tool_calls: [
          { index: 0, id: "call_1", function: { name: "search_jira" } },
        ],
      }),
      piece({ tool_calls: [{ index: 0, function: { arguments: '{"jql":' } }] }),
      piece({
        tool_calls: [{ index: 0, function: { arguments: '"key = A-1"}' } }],
      }),
      piece({
        tool_calls: [
          {
            index: 1,
            id: "call_2",
            function: { name: "get_sprints", arguments: "{}" },
          },
        ],
      }),
      piece({}, "tool_calls"),
    ]);

    const response = await ask(client, () => undefined);

    expect(response.data.choices[0]).toEqual({
      finish_reason: "tool_calls",
      message: {
        content: null,
        tool_calls: [
          {
            id: "call_1",
            function: { name: "search_jira", arguments: '{"jql":"key = A-1"}' },
          },
          { id: "call_2", function: { name: "get_sprints", arguments: "{}" } },
        ],
      },
    });
  });

  it("reads a gateway that ignores the request to stream, without anything to watch", async () => {
    const { client } = gateway(
      [
        {
          choices: [{ finish_reason: "stop", message: { content: "Whole." } }],
        },
      ],
      "application/json"
    );
    const heard: LlmPiece[] = [];

    const response = await ask(client, (said) => heard.push(said));

    expect(heard).toEqual([]);
    expect(response.data.choices[0]!.message.content).toBe("Whole.");
  });

  it("fails when the gateway breaks off in the middle of an answer", async () => {
    const { client } = gateway([
      piece({ content: "Good " }),
      { error: { message: "upstream model crashed" } },
    ]);

    const error = await ask(client, () => undefined).catch(
      (thrown: unknown) => thrown
    );

    expect(error).toBeInstanceOf(IntegrationError);
    expect(error).toMatchObject({
      kind: "server_error",
      detail: "upstream model crashed",
    });
  });
});
