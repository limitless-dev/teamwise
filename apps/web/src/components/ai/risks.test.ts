import { describe, expect, it } from "vitest";

import type {
  AiReference,
  ProjectSprints,
  SprintIssue,
} from "@teamwise/contracts";

import { evidenceFor, issuesByKey, readRisks } from "./risks";

const NOTES = [
  "The sprint is off course: two issues are held up with five days left.",
  "",
  "- **Blocked work:** ATLAS-151 has waited on the infra ticket for 5 days.",
  "  - Next step: chase the infra ticket with Omar today.",
  "- **Nobody owns ATLAS-155**, and it is still to do.",
  "  - It carries 5 points.",
  "  - **Next step:** assign it at stand-up.",
].join("\n");

describe("readRisks", () => {
  it("takes the notes apart into a verdict and its risks, in order", () => {
    expect(readRisks(NOTES)).toEqual({
      verdict:
        "The sprint is off course: two issues are held up with five days left.",
      risks: [
        {
          title: "Blocked work",
          detail: "ATLAS-151 has waited on the infra ticket for 5 days.",
          nextStep: "chase the infra ticket with Omar today.",
          more: [],
        },
        {
          title: "Nobody owns ATLAS-155",
          detail: "and it is still to do.",
          nextStep: "assign it at stand-up.",
          more: ["It carries 5 points."],
        },
      ],
      closing: "",
    });
  });

  it("reads a sentence with no list as a verdict that names no risk", () => {
    expect(readRisks("Nothing looks at risk this sprint.")).toEqual({
      verdict: "Nothing looks at risk this sprint.",
      risks: [],
      closing: "",
    });
  });

  it("finds a next step written on the risk's own line", () => {
    const reading = readRisks(
      "Off course.\n\n- **Stalled:** ATLAS-156 has not moved. Next step: ask Omar what it needs."
    );
    expect(reading?.risks).toEqual([
      {
        title: "Stalled",
        detail: "ATLAS-156 has not moved.",
        nextStep: "ask Omar what it needs.",
        more: [],
      },
    ]);
  });

  it("keeps a bullet that runs on to the next line in one piece", () => {
    const reading = readRisks(
      "Off course.\n\n- **Stalled:** ATLAS-156 has not\n  moved in six days.\n  - Next step: ask Omar\n    what it needs."
    );
    expect(reading?.risks[0]).toMatchObject({
      detail: "ATLAS-156 has not moved in six days.",
      nextStep: "ask Omar what it needs.",
    });
  });

  it("reads a risk with nothing in bold as its detail alone", () => {
    expect(
      readRisks("Off course.\n\n1. Two issues are stalled.")?.risks
    ).toEqual([
      {
        title: null,
        detail: "Two issues are stalled.",
        nextStep: null,
        more: [],
      },
    ]);
  });

  it("keeps what follows the list apart from the last risk", () => {
    const reading = readRisks(
      "Off course.\n\n- **Stalled:** ATLAS-156.\n\nEverything else is moving."
    );
    expect(reading?.risks).toHaveLength(1);
    expect(reading?.closing).toBe("Everything else is moving.");
  });

  it("gives up on text in some other shape, so it is drawn as it is", () => {
    expect(readRisks("Off course.\n\n## Blocked\n- ATLAS-151")).toBeNull();
    expect(readRisks("| Person | Open |\n| --- | --- |")).toBeNull();
  });
});

const issue = (key: string, over: Partial<SprintIssue> = {}): SprintIssue => ({
  key,
  url: `https://jira.test/browse/${key}`,
  summary: `Summary of ${key}`,
  type: "Task",
  status: "In Progress",
  statusCategory: "in_progress",
  priority: null,
  assignee: null,
  memberId: null,
  placeholder: null,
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
  ...over,
});

const reference = (text: string): AiReference => ({
  text,
  url: `https://example.test/${text}`,
  title: null,
});

describe("evidenceFor", () => {
  const project: ProjectSprints = {
    projectId: "p",
    projectName: "Atlas",
    sources: [
      {
        jiraSourceId: "s",
        kind: "PROJECT",
        externalId: "ATLAS",
        name: "Atlas Platform",
        boards: [
          {
            boardId: 1,
            boardName: "Scrum",
            boardType: "scrum",
            activeSprints: [
              {
                id: 42,
                name: "Sprint 42",
                state: "active",
                startDate: null,
                endDate: null,
                goal: null,
                issues: [issue("ATLAS-151", { blocked: true })],
                issueTally: { todo: 0, inProgress: 1, done: 0 },
                pointTally: null,
              },
            ],
            upcomingSprints: [
              {
                id: 43,
                name: "Sprint 43",
                startDate: null,
                endDate: null,
                issues: [issue("ATLAS-190")],
              },
            ],
            openIssues: [issue("ATLAS-170")],
            backlog: [issue("ATLAS-195")],
            backlogTotal: 1,
          },
        ],
        openIssues: [issue("ATLAS-180")],
        problem: null,
      },
    ],
    teams: [],
    unassigned: 0,
  };
  const issues = issuesByKey(project);

  it("holds every issue the screen shows, wherever it sits", () => {
    expect([...issues.keys()].sort()).toEqual([
      "ATLAS-151",
      "ATLAS-170",
      "ATLAS-180",
      "ATLAS-190",
      "ATLAS-195",
    ]);
  });

  it("pairs what a risk names with the issue as collected, each once", () => {
    const [risk] = readRisks(
      "Off course.\n\n- **Blocked:** ATLAS-151 waits on atlas/backend!318.\n  - Next step: review atlas/backend!318, then unblock ATLAS-151."
    )!.risks;
    const references = [
      reference("ATLAS-151"),
      reference("atlas/backend!318"),
      reference("ATLAS-180"),
    ];
    expect(evidenceFor(risk!, references, issues)).toEqual([
      { reference: references[0], issue: issues.get("ATLAS-151") },
      { reference: references[1], issue: null },
    ]);
  });
});
