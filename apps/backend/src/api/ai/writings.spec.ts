import { Logger, NotFoundException } from "@nestjs/common";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { AiNote, Writing } from "@teamwise/contracts";

import { IntegrationError } from "../../integrations/http/integration-error";
import { Writings, type WritingProgress } from "./writings";

const note = { id: "note-1", content: "Written." } as AiNote;

/** Work that goes on until the test says how it ends. */
function work() {
  let progress!: WritingProgress;
  let finish!: (outcome: { note: AiNote }) => void;
  let fail!: (error: unknown) => void;
  const run = (given: WritingProgress) => {
    progress = given;
    return new Promise<{ note: AiNote }>((resolve, reject) => {
      finish = resolve;
      fail = reject;
    });
  };
  return {
    run,
    progress: () => progress,
    finish: (outcome = { note }) => finish(outcome),
    fail: (error: unknown) => fail(error),
  };
}

describe("Writings", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("answers at once with a Writing under way and ends it with what the work came to", async () => {
    const writings = new Writings();
    const briefing = work();

    const started = writings.start("briefing", "daily", briefing.run);

    expect(started).toMatchObject({
      kind: "briefing",
      subject: "daily",
      status: "writing",
      endedAt: null,
      note: null,
    });
    const ended = writings.ended(started.id);
    briefing.finish();
    expect(await ended).toMatchObject({ status: "done", note, error: null });
    expect(writings.all()).toHaveLength(1);
  });

  it("asks nothing twice at a time: a second asking of the same thing joins the first", async () => {
    const writings = new Writings();
    const first = work();
    const second = vi.fn();

    const started = writings.start("handover", "omar", first.run);
    expect(writings.start("handover", "omar", second)).toBe(started);
    expect(second).not.toHaveBeenCalled();
    // Another subject, or another kind, is another Writing.
    expect(writings.start("handover", "nora", work().run).id).not.toBe(
      started.id
    );

    first.finish();
    await writings.ended(started.id);
    // Asked again once it ended, it starts over and replaces how it ended.
    const again = writings.start("handover", "omar", work().run);
    expect(again.id).not.toBe(started.id);
    expect(writings.all().map(({ id }) => id)).not.toContain(started.id);
  });

  it("tells what the model is doing as steps, and keeps the text and the end of the thinking", () => {
    const writings = new Writings();
    const briefing = work();
    const { id } = writings.start("briefing", "daily", briefing.run);
    const now = () => writings.all().find((writing) => writing.id === id)!;
    const progress = briefing.progress();

    progress.step("Reading what teamwise has collected");
    progress.asking("glm-5.3");
    progress.thinking("a".repeat(2_000));
    progress.thinking("the end");
    progress.text("Good ");
    progress.text("morning.");

    expect(now().model).toBe("glm-5.3");
    expect(now().steps.map(({ label }) => label)).toEqual([
      "Reading what teamwise has collected",
      "Waiting for glm-5.3",
      "glm-5.3 is thinking",
      "glm-5.3 is writing",
    ]);
    expect(now().text).toBe("Good morning.");
    expect(now().thinking).toHaveLength(1_500);
    expect(now().thinking.endsWith("the end")).toBe(true);

    // Asked again with more room: what it wrote was not the answer.
    progress.discard();
    progress.asking("glm-5.3");
    progress.text("Good morning, properly.");
    expect(now().text).toBe("Good morning, properly.");
    expect(
      now()
        .steps.map(({ label }) => label)
        .slice(-2)
    ).toEqual(["Waiting for glm-5.3", "glm-5.3 is writing"]);
  });

  it("tells whoever watches of a step at once and of growing text a few times a second", async () => {
    const writings = new Writings();
    const heard: Writing[] = [];
    const unwatch = writings.watch((writing) => heard.push(writing));
    const briefing = work();
    const { id } = writings.start("briefing", "daily", briefing.run);
    const progress = briefing.progress();
    expect(heard).toHaveLength(1);

    progress.asking("glm-5.3");
    expect(heard.at(-1)!.steps).toHaveLength(1);
    const before = heard.length;
    // The first piece is a step ("is writing"); the rest only grow the text.
    for (const word of ["One ", "two ", "three ", "four."]) progress.text(word);
    expect(heard).toHaveLength(before + 1);
    vi.advanceTimersByTime(100);
    expect(heard).toHaveLength(before + 2);
    expect(heard.at(-1)!.text).toBe("One two three four.");

    briefing.finish();
    await writings.ended(id);
    expect(heard.at(-1)).toMatchObject({ status: "done", note });

    unwatch();
    writings.start("briefing", "other", work().run);
    expect(heard.at(-1)!.subject).toBe("daily");
  });

  it("says why it failed in the words the API would have used, and keeps a surprise out of the screen", async () => {
    const logged = vi
      .spyOn(Logger.prototype, "error")
      .mockImplementation(() => undefined);
    const writings = new Writings();
    const refused = work();
    const broken = work();
    const a = writings.start("briefing", "daily", refused.run);
    const b = writings.start("sprint_risks", "p-1", broken.run);

    refused.fail(
      new IntegrationError({
        system: "llm",
        kind: "unauthorized",
        message: "The LLM gateway rejected the token.",
      })
    );
    broken.fail(new TypeError("undefined is not a function"));

    expect(await writings.ended(a.id)).toMatchObject({
      status: "failed",
      error: "The LLM gateway rejected the token.",
      note: null,
    });
    expect((await writings.ended(b.id)).error).toBe(
      "Teamwise hit an unexpected error. The backend log has details."
    );
    expect(logged).toHaveBeenCalledOnce();
    // The work talking on after its end changes nothing.
    refused.progress().text("too late");
    expect((await writings.ended(a.id)).text).toBe("");
  });

  it("keeps one that ended for an hour, or until its text was taken", async () => {
    const writings = new Writings();
    const kept = work();
    const taken = work();
    const under = work();
    const a = writings.start("briefing", "daily", kept.run);
    const b = writings.start("ask", "conversation", taken.run);
    const c = writings.start("handover", "omar", under.run);
    kept.finish();
    taken.finish();
    await writings.ended(a.id);

    writings.forget(b.id);
    // One under way is not let go of.
    writings.forget(c.id);
    expect(writings.all().map(({ id }) => id)).toEqual([a.id, c.id]);
    expect(() => writings.ended(b.id)).toThrow(NotFoundException);

    vi.advanceTimersByTime(61 * 60_000);
    expect(writings.all().map(({ id }) => id)).toEqual([c.id]);
  });

  it("ends what is under way when the backend stops, and lets go of whoever is watching", async () => {
    const writings = new Writings();
    const closed = vi.fn();
    writings.untilStopped(closed);
    const { id } = writings.start("briefing", "daily", work().run);
    const ended = writings.ended(id);

    writings.onModuleDestroy();

    expect(closed).toHaveBeenCalledOnce();
    expect(await ended).toMatchObject({
      status: "failed",
      error: "The backend stopped before this was written. Ask again.",
    });
  });
});
