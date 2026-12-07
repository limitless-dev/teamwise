import { randomUUID } from "node:crypto";
import {
  HttpException,
  Injectable,
  Logger,
  NotFoundException,
  type OnModuleDestroy,
} from "@nestjs/common";

import type { Writing, WritingKind } from "@teamwise/contracts";

import { IntegrationError } from "../../integrations/http/integration-error";

/** How long a Writing that ended is still told of. */
const KEPT_MS = 60 * 60_000;
/** How much of a model's thinking is kept: the screen shows where it is now. */
const THINKING_KEPT = 1_500;
/** The least time between two tellings of the same Writing while it grows. */
const TELL_EVERY_MS = 100;

/** What a Writing came to: a note, an answer or a draft, by its kind. */
export type WritingOutcome = Partial<
  Pick<Writing, "note" | "answer" | "comment" | "issue">
>;

/** How the work behind a Writing says where it is. */
export type WritingProgress = {
  /** Something teamwise is doing now, in words for the screen. */
  step(label: string): void;
  /** The model is being asked and has not said anything yet. */
  asking(model: string): void;
  thinking(piece: string): void;
  text(piece: string): void;
  /** What the model wrote so far is not the answer after all. */
  discard(): void;
};

type Entry = {
  writing: Writing;
  /** What the model is doing, so each change of it becomes a step. */
  phase: "working" | "waiting" | "thinking" | "writing";
  timer: ReturnType<typeof setTimeout> | null;
  ended: Array<(writing: Writing) => void>;
};

/**
 * Every asking of a model, kept in memory from the click until an hour after
 * it ended. The work goes on here whatever the screen that asked does, and
 * whoever watches is told as it moves: each step, the model's thinking, the
 * answer as far as it is written. A restart of the backend ends them all,
 * which costs a click.
 */
@Injectable()
export class Writings implements OnModuleDestroy {
  private readonly logger = new Logger(Writings.name);
  private readonly entries = new Map<string, Entry>();
  private readonly watchers = new Set<(writing: Writing) => void>();
  private readonly closers = new Set<() => void>();

  /**
   * Starts `work` as a Writing and answers with it at once. When one of the
   * same kind about the same subject is under way, that one is answered
   * with instead: a model is not asked the same thing twice at a time.
   */
  start(
    kind: WritingKind,
    subject: string,
    work: (progress: WritingProgress) => Promise<WritingOutcome>
  ): Writing {
    this.prune();
    for (const [id, { writing }] of this.entries) {
      if (writing.kind !== kind || writing.subject !== subject) continue;
      if (writing.status === "writing") return writing;
      // The new asking takes the place of how the last one ended.
      this.entries.delete(id);
    }
    const entry: Entry = {
      writing: {
        id: randomUUID(),
        kind,
        subject,
        status: "writing",
        startedAt: new Date().toISOString(),
        endedAt: null,
        model: null,
        steps: [],
        thinking: "",
        text: "",
        error: null,
        note: null,
        answer: null,
        comment: null,
        issue: null,
      },
      phase: "working",
      timer: null,
      ended: [],
    };
    this.entries.set(entry.writing.id, entry);
    this.tell(entry, true);
    void work(this.progress(entry)).then(
      (outcome) => {
        this.end(entry, { status: "done", ...outcome });
      },
      (error: unknown) => {
        this.end(entry, { status: "failed", error: this.reason(error) });
      }
    );
    return entry.writing;
  }

  /** Those under way and those that ended lately, the oldest first. */
  all(): Writing[] {
    this.prune();
    return [...this.entries.values()].map(({ writing }) => writing);
  }

  /** One Writing, once it has ended. */
  ended(id: string): Promise<Writing> {
    const entry = this.entries.get(id);
    if (!entry) {
      throw new NotFoundException(
        "That writing is no longer kept. Ask for it again."
      );
    }
    if (entry.writing.status !== "writing") {
      return Promise.resolve(entry.writing);
    }
    return new Promise((resolve) => entry.ended.push(resolve));
  }

  /** Lets go of a Writing that ended, once its text was taken or read. */
  forget(id: string): void {
    if (this.entries.get(id)?.writing.status !== "writing") {
      this.entries.delete(id);
    }
  }

  /** Tells `watcher` of every change from now on, until the answer is called. */
  watch(watcher: (writing: Writing) => void): () => void {
    this.watchers.add(watcher);
    return () => this.watchers.delete(watcher);
  }

  /** Called when the backend stops, so nobody is left waiting on it. */
  untilStopped(close: () => void): () => void {
    this.closers.add(close);
    return () => this.closers.delete(close);
  }

  onModuleDestroy() {
    for (const close of this.closers) close();
    this.closers.clear();
    for (const entry of this.entries.values()) {
      if (entry.timer) clearTimeout(entry.timer);
      if (entry.writing.status === "writing") {
        this.end(entry, {
          status: "failed",
          error: "The backend stopped before this was written. Ask again.",
        });
      }
    }
  }

  private progress(entry: Entry): WritingProgress {
    const change = (changes: Partial<Writing>, now = false) => {
      // The work may still be talking after the backend ended its Writing.
      if (entry.writing.status !== "writing") return;
      entry.writing = { ...entry.writing, ...changes };
      this.tell(entry, now);
    };
    /** A step, told at once together with whatever else changed with it. */
    const step = (label: string, changes: Partial<Writing> = {}) => {
      const same = entry.writing.steps.at(-1)?.label === label;
      change(
        {
          ...changes,
          steps: same
            ? entry.writing.steps
            : [...entry.writing.steps, { label, at: new Date().toISOString() }],
        },
        true
      );
    };
    return {
      step: (label) => {
        entry.phase = "working";
        step(label);
      },
      asking: (model) => {
        entry.phase = "waiting";
        step(`Waiting for ${model}`, { model });
      },
      thinking: (piece) => {
        const thinking = (entry.writing.thinking + piece).slice(-THINKING_KEPT);
        if (entry.phase === "thinking") {
          change({ thinking });
          return;
        }
        entry.phase = "thinking";
        step(`${entry.writing.model ?? "The model"} is thinking`, { thinking });
      },
      text: (piece) => {
        const text = entry.writing.text + piece;
        if (entry.phase === "writing") {
          change({ text });
          return;
        }
        // The first words go with the step that says they are coming.
        entry.phase = "writing";
        step(`${entry.writing.model ?? "The model"} is writing`, { text });
      },
      discard: () => {
        change({ thinking: "", text: "" }, true);
      },
    };
  }

  private end(entry: Entry, changes: Partial<Writing>) {
    if (entry.writing.status !== "writing") return;
    entry.writing = {
      ...entry.writing,
      ...changes,
      endedAt: new Date().toISOString(),
    };
    this.tell(entry, true);
    for (const resolve of entry.ended.splice(0)) resolve(entry.writing);
  }

  /** Tells the watchers, at once or with whatever else changes meanwhile. */
  private tell(entry: Entry, now: boolean) {
    const send = () => {
      if (entry.timer) clearTimeout(entry.timer);
      entry.timer = null;
      for (const watcher of this.watchers) watcher(entry.writing);
    };
    if (now) {
      send();
      return;
    }
    entry.timer ??= setTimeout(send, TELL_EVERY_MS);
  }

  /** Why it failed, in the words the API would have answered with. */
  private reason(error: unknown): string {
    if (error instanceof IntegrationError || error instanceof HttpException) {
      return error.message;
    }
    this.logger.error(error);
    return "Teamwise hit an unexpected error. The backend log has details.";
  }

  private prune() {
    const oldest = Date.now() - KEPT_MS;
    for (const [id, { writing }] of this.entries) {
      if (writing.endedAt !== null && Date.parse(writing.endedAt) < oldest) {
        this.entries.delete(id);
      }
    }
  }
}
