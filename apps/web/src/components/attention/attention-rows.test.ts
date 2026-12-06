import { describe, expect, it } from "vitest";

import type { AttentionItem } from "@teamwise/contracts";

import { toRows } from "./attention-rows";

const item = (over: Partial<AttentionItem>): AttentionItem => ({
  key: "key",
  kind: "assigned_issue",
  scope: "personal",
  priority: "later",
  subject: "issue:ATLAS-1",
  system: "jira",
  title: "An issue",
  detail: null,
  reference: "ATLAS-1",
  url: null,
  projectName: "Atlas",
  repositoryId: null,
  actor: null,
  occurredAt: null,
  dismissed: false,
  target: null,
  ...over,
});

describe("toRows", () => {
  it("shows several reasons about one subject as one row, most pressing first", () => {
    const rows = toRows([
      item({
        key: "blocked",
        kind: "blocked_issue",
        scope: "team",
        priority: "first",
        subject: "issue:ATLAS-151",
        title: "Rotate the credentials",
      }),
      item({ key: "review", priority: "first", subject: "merge-request:a!1" }),
      item({
        key: "mention",
        kind: "mention",
        priority: "first",
        subject: "issue:ATLAS-151",
      }),
      item({ key: "assigned", priority: "next", subject: "issue:ATLAS-151" }),
    ]);

    expect(rows.map((row) => row.subject)).toEqual([
      "issue:ATLAS-151",
      "merge-request:a!1",
    ]);
    expect(rows[0]).toMatchObject({
      priority: "first",
      title: "Rotate the credentials",
    });
    expect(rows[0]!.reasons.map((reason) => reason.key)).toEqual([
      "blocked",
      "mention",
      "assigned",
    ]);
  });

  it("takes the link and the action target from whichever reason has them", () => {
    const target = { type: "jira_issue", issueKey: "ATLAS-9" } as const;
    const [row] = toRows([
      item({ key: "a", subject: "s" }),
      item({ key: "b", subject: "s", url: "https://jira/ATLAS-9", target }),
    ]);

    expect(row).toMatchObject({ url: "https://jira/ATLAS-9", target });
  });
});
