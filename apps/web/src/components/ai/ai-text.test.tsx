import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { AiReference } from "@teamwise/contracts";

import { AiText } from "./ai-text";

const issue: AiReference = {
  text: "ATLAS-151",
  url: "https://jira.test/browse/ATLAS-151",
  title: "Rotate the staging database credentials",
};

describe("AiText", () => {
  it("draws the shape teamwise asks a model for", () => {
    render(
      <AiText
        references={[issue]}
        content={[
          "The sprint is behind.",
          "",
          "## Needs you",
          "- ATLAS-151 is blocked: **reply today**.",
          "  - Next step: chase the infra ticket.",
        ].join("\n")}
      />
    );

    expect(screen.getByText("The sprint is behind.").tagName).toBe("P");
    expect(screen.getByRole("heading", { name: "Needs you" })).toBeTruthy();
    expect(screen.getByText("reply today").tagName).toBe("STRONG");
    expect(screen.getAllByRole("list")).toHaveLength(2);
    expect(
      screen.getByRole("link", { name: "ATLAS-151" }).getAttribute("href")
    ).toBe(issue.url);
  });

  it("links only what teamwise has collected", () => {
    render(<AiText references={[issue]} content="ATLAS-999 and ATLAS-151." />);

    expect(screen.getAllByRole("link")).toHaveLength(1);
    expect(screen.getByText(/ATLAS-999 and/)).toBeTruthy();
  });

  it("keeps the line breaks of text that is not Markdown", () => {
    const { container } = render(
      <AiText references={[]} content={"First line.\nSecond line."} />
    );

    expect(container.querySelectorAll("br")).toHaveLength(1);
  });

  it("shows no image a model points at", () => {
    const { container } = render(
      <AiText references={[]} content="![x](https://example.test/x.png)" />
    );

    expect(container.querySelector("img")).toBeNull();
  });
});
