import { z } from "zod";

const seconds = z
  .number()
  .int("Use whole seconds")
  .min(30, "At least 30 seconds, to keep the load on Jira and GitLab modest")
  .max(86_400, "At most one day");

const days = z.number().int("Use whole days").min(1).max(60);

/** How many closed sprints of a board teamwise reads back, newest first. */
export const MAX_CLOSED_SPRINTS = 12;
/** How many weeks back the resolved issues of a board without sprints are read. */
export const RESOLVED_WEEKS = 12;

/** How often each kind of data is refreshed, in seconds. */
export const pollingSettingsSchema = z.object({
  /** To-dos, review requests, assigned issues and mentions. */
  attention: seconds,
  /** Pipeline results on Environment branches. */
  pipelines: seconds,
  /** Open Merge Requests across the Repositories. */
  mergeRequests: seconds,
  /** Sprint contents of every Jira Source. */
  sprints: seconds,
  /** Gaps along every Deployment Path. */
  gaps: seconds,
  /** Release tags. */
  releases: seconds,
  /** Test reports and coverage from the coverage branch. */
  coverage: seconds,
  /** Vulnerabilities per Package. */
  vulnerabilities: seconds,
  /** Each Repository's history, fetched into teamwise's own clone. */
  code: seconds,
});
export type PollingSettings = z.infer<typeof pollingSettingsSchema>;
export type PollingKind = keyof PollingSettings;
export const pollingKindSchema = pollingSettingsSchema.keyof();

export const thresholdSettingsSchema = z.object({
  /** An open Merge Request with no activity for this long is stale. */
  staleMergeRequestDays: days,
  /** A sprint issue whose status has not changed for this long is stalled. */
  stalledIssueDays: days,
  /** How far back the history of the code is read for the Findings. */
  codeWindowDays: z
    .number()
    .int("Use whole days")
    .min(30, "At least 30 days")
    .max(730, "At most two years"),
  /** A file changed at least this often in that time is a hotspot. */
  hotspotChanges: z.number().int().min(2).max(500),
  /** A file with at least this many TODO and FIXME notes is listed. */
  markerCount: z.number().int().min(1).max(200),
  /**
   * An Area has a single owner when one person still here holds at least
   * this share of what those still here know of it, in percent, ...
   */
  ownerSharePercent: z.number().int().min(50).max(100),
  /** ... and nobody else holds this much. Below it, a share is not Knowledge. */
  secondSharePercent: z.number().int().min(1).max(49),
  /** A person's Usual is averaged over this many of the last closed sprints. */
  usualSprints: z
    .number()
    .int("Use whole sprints")
    .min(2, "At least 2 sprints")
    .max(MAX_CLOSED_SPRINTS, `At most ${MAX_CLOSED_SPRINTS} sprints`),
  /** What a person holds is marked from this share of their Usual, in percent. */
  aboveUsualPercent: z
    .number()
    .int()
    .min(110, "At least 110%")
    .max(500, "At most 500%"),
});
export type ThresholdSettings = z.infer<typeof thresholdSettingsSchema>;

export const settingsSchema = z.object({
  polling: pollingSettingsSchema,
  thresholds: thresholdSettingsSchema,
  /** Coverage branch given to a newly added Repository. */
  defaultCoverageBranch: z
    .string()
    .trim()
    .min(1, "Enter a branch")
    .max(200)
    .regex(/^\S+$/, "A branch name has no spaces"),
  /** The LLM model the AI features use. Null: the gateway's default. */
  aiModel: z.string().trim().min(1).max(200).nullable(),
  /**
   * Jira usernames of the Placeholders: an issue Jira assigns to one of
   * them counts as assigned to nobody.
   */
  placeholders: z
    .array(z.string().trim().min(1, "Enter a Jira username").max(200))
    .max(100),
});
export type Settings = z.infer<typeof settingsSchema>;

/**
 * Tells a Placeholder from anyone else by Jira username, whatever the case.
 * Someone Jira gives no username is never one.
 */
export function placeholderTest(placeholders: ReadonlyArray<string>) {
  const usernames = new Set(placeholders.map((name) => name.toLowerCase()));
  return (username: string | null | undefined): boolean =>
    typeof username === "string" && usernames.has(username.toLowerCase());
}

/** What a fresh install uses until the team lead changes it. */
export const DEFAULT_SETTINGS: Settings = {
  polling: {
    attention: 60,
    pipelines: 60,
    mergeRequests: 300,
    sprints: 600,
    gaps: 600,
    releases: 900,
    coverage: 900,
    vulnerabilities: 1800,
    code: 3600,
  },
  thresholds: {
    staleMergeRequestDays: 3,
    stalledIssueDays: 3,
    codeWindowDays: 365,
    hotspotChanges: 8,
    markerCount: 5,
    ownerSharePercent: 70,
    secondSharePercent: 15,
    usualSprints: 6,
    aboveUsualPercent: 150,
  },
  defaultCoverageBranch: "develop",
  aiModel: null,
  placeholders: [],
};

/** Plain-language labels for each polling kind, in display order. */
export const POLLING_KINDS: ReadonlyArray<{
  kind: PollingKind;
  label: string;
  description: string;
}> = [
  {
    kind: "attention",
    label: "Needs my attention",
    description:
      "GitLab to-dos, review requests, issues assigned to you and Jira mentions.",
  },
  {
    kind: "pipelines",
    label: "Environment pipelines",
    description: "The latest pipeline result on every Environment branch.",
  },
  {
    kind: "mergeRequests",
    label: "Merge Requests",
    description:
      "Open Merge Requests in your Repositories, for the stale list.",
  },
  {
    kind: "sprints",
    label: "Sprints",
    description:
      "Sprints and their issues for every Jira Source, and the closed sprints behind Workload.",
  },
  {
    kind: "gaps",
    label: "Gaps",
    description: "What separates the two Environments of each Deployment Path.",
  },
  {
    kind: "releases",
    label: "Releases",
    description: "Tags marking production deployments.",
  },
  {
    kind: "coverage",
    label: "Tests and coverage",
    description:
      "Test results, their timing and the coverage figure from each Repository's coverage branch.",
  },
  {
    kind: "vulnerabilities",
    label: "Vulnerabilities",
    description: "GitLab's vulnerability report for each Repository.",
  },
  {
    kind: "code",
    label: "Code history",
    description:
      "Each Repository's history, fetched into teamwise's own clone for the Insights.",
  },
];
