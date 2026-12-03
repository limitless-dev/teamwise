import { z } from "zod";

const seconds = z
  .number()
  .int("Use whole seconds")
  .min(30, "At least 30 seconds, to keep the load on Jira and GitLab modest")
  .max(86_400, "At most one day");

const days = z.number().int("Use whole days").min(1).max(60);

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
  /** Gaps along every Promotion Path. */
  gaps: seconds,
  /** Release tags. */
  releases: seconds,
  /** Coverage from the coverage branch. */
  coverage: seconds,
  /** Vulnerabilities per Package. */
  vulnerabilities: seconds,
});
export type PollingSettings = z.infer<typeof pollingSettingsSchema>;
export type PollingKind = keyof PollingSettings;
export const pollingKindSchema = pollingSettingsSchema.keyof();

export const thresholdSettingsSchema = z.object({
  /** An open Merge Request with no activity for this long is stale. */
  staleMergeRequestDays: days,
  /** A sprint issue whose status has not changed for this long is stalled. */
  stalledIssueDays: days,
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
});
export type Settings = z.infer<typeof settingsSchema>;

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
  },
  thresholds: {
    staleMergeRequestDays: 3,
    stalledIssueDays: 3,
  },
  defaultCoverageBranch: "develop",
  aiModel: null,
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
    description: "Sprints and their issues for every Jira Source.",
  },
  {
    kind: "gaps",
    label: "Gaps",
    description: "What separates the two Environments of each Promotion Path.",
  },
  {
    kind: "releases",
    label: "Releases",
    description: "Tags marking production deployments.",
  },
  {
    kind: "coverage",
    label: "Coverage",
    description: "The coverage figure from each Repository's coverage branch.",
  },
  {
    kind: "vulnerabilities",
    label: "Vulnerabilities",
    description: "GitLab's vulnerability report for each Repository.",
  },
];
