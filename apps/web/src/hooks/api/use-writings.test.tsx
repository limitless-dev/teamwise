import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { AxiosAdapter } from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { AiNote, Writing } from "@teamwise/contracts";

import { apiClient } from "@/lib/api/client";

import { useBriefing, useWriteBriefing } from "./use-ai";
import { useAsking, useTaking, useWritingsStream } from "./use-writings";

/** The backend's stream of Writings, as far as the app listens to it. */
class FakeStream {
  public static open: Array<FakeStream> = [];
  public static readonly CLOSED = 2;
  public readyState = 1;
  private readonly listeners = new Map<
    string,
    Array<(event: { data: string }) => void>
  >();

  public constructor(public readonly url: string) {
    FakeStream.open.push(this);
  }

  public addEventListener(
    type: string,
    listener: (event: { data: string }) => void
  ) {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
  }

  public close() {
    this.readyState = FakeStream.CLOSED;
  }

  /** Says something to the app, and lets it take that in. */
  public async tell(type: string, data: unknown) {
    await act(async () => {
      for (const listener of this.listeners.get(type) ?? []) {
        listener({ data: JSON.stringify(data) });
      }
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
}

const writing = (changes: Partial<Writing> = {}): Writing => ({
  id: "w-1",
  kind: "briefing",
  subject: "daily",
  status: "writing",
  startedAt: "2026-12-07T09:00:00.000Z",
  endedAt: null,
  model: "glm-5.3",
  steps: [{ label: "Waiting for glm-5.3", at: "2026-12-07T09:00:01.000Z" }],
  thinking: "",
  text: "",
  error: null,
  note: null,
  answer: null,
  comment: null,
  issue: null,
  ...changes,
});

const note = { id: "note-1", kind: "briefing", content: "Done." } as AiNote;

describe("following a model's writing", () => {
  let requests: Array<string>;
  /** What the backend answers, by "METHOD path". */
  let backend: Record<string, unknown>;
  let wrapper: (props: { children: ReactNode }) => ReactNode;

  beforeEach(() => {
    FakeStream.open = [];
    vi.stubGlobal("EventSource", FakeStream);
    requests = [];
    backend = { "GET /ai/briefing": { note: null } };
    const adapter: AxiosAdapter = (config) => {
      const request = `${config.method?.toUpperCase()} ${config.url}`;
      requests.push(request);
      return Promise.resolve({
        data: backend[request] ?? null,
        status: 200,
        statusText: "OK",
        headers: {},
        config,
      });
    };
    apiClient.defaults.adapter = adapter;
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    wrapper = ({ children }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  /** The briefing bar's view of things, with the app's stream beside it. */
  async function briefing(known: Array<Writing> = []) {
    const rendered = renderHook(
      () => {
        useWritingsStream();
        return { note: useBriefing().data, write: useWriteBriefing() };
      },
      { wrapper }
    );
    const [stream] = FakeStream.open;
    // What the backend says first to whoever connects: all it has.
    await stream!.tell("writings", { writings: known });
    return { ...rendered, stream: stream! };
  }

  it("finds a Writing that was started before the screen opened, and follows it to the note", async () => {
    const { result, stream } = await briefing([writing()]);

    // Nothing was asked for here, and still it is known to be under way.
    expect(result.current.write.isWriting).toBe(true);
    expect(result.current.write.writing?.steps.at(-1)?.label).toBe(
      "Waiting for glm-5.3"
    );
    expect(stream.url).toBe("/api/v1/ai/writings/events");

    await stream.tell("writing", { writing: writing({ text: "Good morn" }) });
    expect(result.current.write.writing?.text).toBe("Good morn");

    // It ends: the note is where the screen reads it, without asking again.
    requests.length = 0;
    await stream.tell("writing", {
      writing: writing({ status: "done", text: "Done.", note }),
    });
    expect(result.current.write.isWriting).toBe(false);
    expect(result.current.note).toEqual(note);
    expect(requests).toEqual([]);
  });

  it("answers the click at once and does not let that answer undo what the stream told since", async () => {
    let answer!: (value: unknown) => void;
    backend["POST /ai/briefing"] = new Promise((resolve) => {
      answer = resolve;
    });
    apiClient.defaults.adapter = ((config) => {
      const request = `${config.method?.toUpperCase()} ${config.url}`;
      return Promise.resolve(backend[request]).then((data) => ({
        data,
        status: 200,
        statusText: "OK",
        headers: {},
        config,
      }));
    }) satisfies AxiosAdapter;
    const { result, stream } = await briefing();

    act(() => {
      result.current.write.ask();
    });
    await waitFor(() => {
      expect(result.current.write.isWriting).toBe(true);
    });
    // The stream is ahead of the request that asked.
    await stream.tell("writing", {
      writing: writing({ text: "Good morning" }),
    });
    await act(async () => {
      answer({ writing: writing({ steps: [] }) });
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(result.current.write.writing?.text).toBe("Good morning");
  });

  it("says why an asking failed to a screen that comes back to it, until it is asked again", async () => {
    const { result, stream } = await briefing([
      writing({
        status: "failed",
        error: "The LLM gateway rejected the token.",
      }),
    ]);

    expect(result.current.write).toMatchObject({
      isWriting: false,
      error: "The LLM gateway rejected the token.",
    });

    // Asked again: the new Writing takes the place of the failed one.
    await stream.tell("writing", { writing: writing({ id: "w-2" }) });
    expect(result.current.write).toMatchObject({
      isWriting: true,
      error: null,
    });
  });

  it("hands an answer over once, also one written while the screen was closed, and lets the backend forget it", async () => {
    const answer = {
      content: "Two issues.",
      references: [],
      model: "glm-5.3",
      consulted: [],
    };
    const taken: Array<string> = [];

    const { result, rerender } = renderHook(
      () => {
        useWritingsStream();
        const ask = useAsking("ask", "c-1", "/ai/ask", () => ({}));
        useTaking(ask.ended, ({ answer: given }) => {
          taken.push(given!.content);
        });
        return ask;
      },
      { wrapper }
    );

    await FakeStream.open[0]!.tell("writings", {
      writings: [
        writing({ kind: "ask", subject: "c-1", status: "done", answer }),
      ],
    });

    expect(taken).toEqual(["Two issues."]);
    rerender();
    expect(taken).toHaveLength(1);
    expect(result.current.ended).toBeUndefined();
    expect(requests).toContain("DELETE /ai/writings/w-1");
  });

  it("asks for the stream again when the backend was away, and reads again what may have been written meanwhile", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const { result, stream } = await briefing([writing()]);
      expect(result.current.write.isWriting).toBe(true);

      // The backend restarts: the browser gives the stream up.
      stream.close();
      await stream.tell("error", {});
      await act(() => vi.advanceTimersByTimeAsync(2_000));
      expect(FakeStream.open).toHaveLength(2);

      // It is back, and knows nothing of the Writing: it ended unseen.
      backend["GET /ai/briefing"] = { note };
      await FakeStream.open[1]!.tell("writings", { writings: [] });
      expect(result.current.write.isWriting).toBe(false);
      await waitFor(() => {
        expect(result.current.note).toEqual(note);
      });
    } finally {
      vi.useRealTimers();
    }
  });
});
