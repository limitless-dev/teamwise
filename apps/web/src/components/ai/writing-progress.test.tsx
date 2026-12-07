import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { Writing } from "@teamwise/contracts";

import { WritingProgress, WritingStep } from "./writing-progress";

const writing = (changes: Partial<Writing> = {}): Writing => ({
  id: "w-1",
  kind: "briefing",
  subject: "daily",
  status: "writing",
  startedAt: new Date().toISOString(),
  endedAt: null,
  model: "glm-5.3",
  steps: [
    {
      label: "Reading what teamwise has collected",
      at: "2026-12-07T09:00:00Z",
    },
    { label: "glm-5.3 is thinking", at: new Date().toISOString() },
  ],
  thinking: "",
  text: "",
  error: null,
  note: null,
  answer: null,
  comment: null,
  issue: null,
  ...changes,
});

describe("WritingProgress", () => {
  it("says something is under way before the backend has answered the click", () => {
    render(<WritingProgress writing={undefined} starting="Asking for it" />);

    expect(screen.getByRole("status").textContent).toBe("Asking for it…");
  });

  it("lists the steps taken with the one under way last, and what the model is thinking", () => {
    render(
      <WritingProgress
        writing={writing({ thinking: "The lead wants the bottom line." })}
      />
    );

    const steps = screen.getAllByRole("listitem");
    expect(steps.map((step) => step.textContent)).toEqual([
      "Reading what teamwise has collected",
      "glm-5.3 is thinking…",
    ]);
    expect(screen.getByText("The lead wants the bottom line.")).toBeTruthy();
  });

  it("shows the answer as far as it is written, in place of the thinking", () => {
    render(
      <WritingProgress
        writing={writing({
          thinking: "The lead wants the bottom line.",
          text: "Two things need you.\n\n- **Blocked:** ATLAS-1",
        })}
      />
    );

    expect(screen.getByText("Two things need you.")).toBeTruthy();
    // Drawn as the note will be, not as the Markdown it is written in.
    expect(screen.getByText("Blocked:").tagName).toBe("STRONG");
    expect(screen.queryByText("The lead wants the bottom line.")).toBeNull();
  });

  it("shows a draft as the plain sentences it is, and only the step under way where room is short", () => {
    render(
      <WritingProgress
        brief
        plain
        writing={writing({ text: "Omar, what is **blocking** this?" })}
      />
    );

    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    expect(screen.getByText("Omar, what is **blocking** this?")).toBeTruthy();
  });
});

describe("WritingStep", () => {
  it("is the step under way, on one line", () => {
    render(<WritingStep writing={writing()} />);

    expect(screen.getByRole("status").textContent).toBe("glm-5.3 is thinking…");
  });
});
