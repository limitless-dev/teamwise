import { describe, expect, it } from "vitest";

import type { IssueDirectory } from "@teamwise/contracts";

import { holderName, withoutPlaceholders } from "./placeholders";

describe("Placeholders", () => {
  const ref = (key: string, assignee: string | null, username: string | null) =>
    ({
      key,
      summary: key,
      type: "Story",
      status: "To Do",
      statusCategory: "todo",
      assignee,
      assigneeUsername: username,
      url: "",
    }) satisfies IssueDirectory[string];

  it("takes a Placeholder's name off the issues a key leads to, and nobody else's", () => {
    const directory = {
      "A-1": ref("A-1", "Jira Default", "Jira.Default"),
      "A-2": ref("A-2", "Nora", "nora.dev"),
      // Collected before usernames were kept: left as it was.
      "A-3": ref("A-3", "Jira Default", null),
    };

    const shown = withoutPlaceholders(directory, ["jira.default"]);

    expect(shown["A-1"]).toMatchObject({ assignee: null });
    expect(shown["A-2"]).toMatchObject({ assignee: "Nora" });
    expect(shown["A-3"]).toMatchObject({ assignee: "Jira Default" });
    expect(withoutPlaceholders(directory, [])).toBe(directory);
  });

  it("names whoever holds an issue as Jira answered it, unless a Placeholder does", () => {
    const xx = { name: "xx", displayName: "Jira Default" };
    expect(holderName(xx, [])).toBe("Jira Default");
    expect(holderName(xx, ["XX"])).toBeNull();
    expect(holderName(null, ["xx"])).toBeNull();
  });
});
