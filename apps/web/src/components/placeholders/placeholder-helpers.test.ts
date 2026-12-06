import { describe, expect, it } from "vitest";

import type { SprintIssue, SprintsView } from "@teamwise/contracts";

import { cleanUsername, placeholderUse } from "./placeholder-helpers";

const issue = (
  key: string,
  placeholder: string | null,
  statusCategory: SprintIssue["statusCategory"] = "todo"
): SprintIssue => ({
  key,
  url: "",
  summary: key,
  type: "Story",
  status: "To Do",
  statusCategory,
  priority: null,
  assignee: null,
  memberId: null,
  placeholder: placeholder
    ? { username: placeholder, displayName: "Jira Default" }
    : null,
  qa: null,
  qaMemberId: null,
  parentKey: null,
  links: [],
  points: null,
  updatedAt: null,
  statusChangedAt: null,
  lastStatusChange: null,
  dueDate: null,
  fixVersions: [],
  blocked: false,
  stalled: false,
});

const view = (
  sprint: Array<SprintIssue>,
  backlog: Array<SprintIssue>
): SprintsView => ({
  projects: [
    {
      projectId: "p",
      projectName: "Atlas",
      teams: [],
      unassigned: 0,
      sources: [
        {
          jiraSourceId: "s",
          kind: "PROJECT",
          externalId: "ATLAS",
          name: "Atlas",
          openIssues: [],
          problem: null,
          boards: [
            {
              boardId: 1,
              boardName: "Atlas",
              boardType: "scrum",
              openIssues: [],
              upcomingSprints: [],
              backlog,
              backlogTotal: backlog.length,
              activeSprints: [
                {
                  id: 42,
                  name: "Sprint 42",
                  state: "active",
                  startDate: null,
                  endDate: null,
                  goal: null,
                  issues: sprint,
                  issueTally: { todo: 0, inProgress: 0, done: 0 },
                  pointTally: null,
                },
              ],
            },
          ],
        },
      ],
    },
  ],
  stalledAfterDays: 3,
  qaField: null,
  freshness: [],
});

describe("placeholderUse", () => {
  it("counts the open issues Jira gives each Placeholder, wherever they are planned", () => {
    const use = placeholderUse(
      view(
        [
          issue("A-1", "Jira.Default"),
          issue("A-2", "jira.default", "done"),
          issue("A-3", null),
        ],
        // The same issue reached again is not counted again.
        [
          issue("A-4", "jira.default", "in_progress"),
          issue("A-1", "Jira.Default"),
        ]
      )
    );

    expect([...use]).toEqual([
      ["jira.default", { displayName: "Jira Default", openIssues: 2 }],
    ]);
  });

  it("knows nothing before the sprints were collected", () => {
    expect(placeholderUse(undefined).size).toBe(0);
  });
});

describe("cleanUsername", () => {
  it("drops the spaces and the @ a username is often typed with", () => {
    expect(cleanUsername("  @jira.default ")).toBe("jira.default");
  });
});
