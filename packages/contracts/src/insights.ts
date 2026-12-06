import { z } from "zod";

import { actionLogEntrySchema } from "./actions";
import { idSchema, timestampSchema } from "./common";
import { issueDirectorySchema } from "./issues";
import { excludedRepositorySchema } from "./projects";
import { freshnessSchema } from "./refresh";

// ── Authors ─────────────────────────────────────────────────────────────────

/**
 * What the lead has said an Author is. unsorted: not said yet. left: no
 * longer works with the lead. ignored: a bot, or someone from another team.
 */
export const authorStandingSchema = z.enum([
  "unsorted",
  "member",
  "left",
  "ignored",
]);
export type AuthorStanding = z.infer<typeof authorStandingSchema>;

/** A person as a Repository's history names them: one e-mail address. */
export const authorSchema = z.object({
  email: z.string(),
  name: z.string(),
  standing: authorStandingSchema,
  /** The Member this Author is, when the standing is "member". */
  memberId: idSchema.nullable(),
  /** Changes in the history that was read, across the Repositories. */
  commits: z.number().int(),
  firstAt: timestampSchema.nullable(),
  lastAt: timestampSchema.nullable(),
  /** Names of the Repositories they wrote in. */
  repositories: z.array(z.string()),
  /** What teamwise would pick for an unsorted Author, with its reason. */
  suggestion: z
    .object({
      standing: authorStandingSchema,
      memberId: idSchema.nullable(),
      reason: z.string(),
    })
    .nullable(),
});
export type Author = z.infer<typeof authorSchema>;

export const authorsViewSchema = z.object({
  authors: z.array(authorSchema),
  freshness: z.array(freshnessSchema),
});
export type AuthorsView = z.infer<typeof authorsViewSchema>;

export const authorSortingSchema = z
  .object({
    email: z.string().trim().toLowerCase().min(3).max(320),
    standing: authorStandingSchema,
    memberId: idSchema.nullish().transform((value) => value ?? null),
  })
  .refine(
    (value) => (value.standing === "member") === (value.memberId !== null),
    {
      message: "Choose the Member this Author is",
      path: ["memberId"],
    }
  );
export type AuthorSorting = z.infer<typeof authorSortingSchema>;

export const authorSortingsSchema = z.object({
  authors: z.array(authorSortingSchema).min(1).max(500),
});
export type AuthorSortings = z.infer<typeof authorSortingsSchema>;

// ── Areas ───────────────────────────────────────────────────────────────────

const areaPath = z
  .string()
  .trim()
  .min(1, "Enter a path")
  .max(300)
  .transform((value) => value.replace(/^\/+|\/+$/g, ""))
  .refine((value) => value.length > 0 && !value.split("/").includes(".."), {
    message: "A path inside the Repository, such as src/billing",
  });

/** A named part of a Repository: every file below any of its paths. */
export const areaSchema = z.object({
  name: z.string().trim().min(1, "Give the Area a name").max(80),
  paths: z.array(areaPath).min(1, "Give the Area at least one path").max(50),
});
export type Area = z.infer<typeof areaSchema>;

export const areasInputSchema = z
  .object({ areas: z.array(areaSchema).max(200) })
  .refine(
    ({ areas }) =>
      new Set(areas.map((area) => area.name.toLowerCase())).size ===
      areas.length,
    { message: "Two Areas have the same name", path: ["areas"] }
  );
export type AreasInput = z.infer<typeof areasInputSchema>;

export const repositoryAreasSchema = z.object({
  repositoryId: idSchema,
  /** True while these are teamwise's proposal, not yet the lead's own. */
  proposed: z.boolean(),
  areas: z.array(areaSchema),
  /** Folders of the Repository as last read, to pick paths from. */
  folders: z.array(z.string()),
});
export type RepositoryAreas = z.infer<typeof repositoryAreasSchema>;

// ── Findings ────────────────────────────────────────────────────────────────

/**
 * hotspot: a file that changes often. markers: a file holding many TODO and
 * FIXME notes.
 */
export const findingKindSchema = z.enum(["hotspot", "markers"]);
export type FindingKind = z.infer<typeof findingKindSchema>;

export const findingStateSchema = z.enum(["open", "tracked", "accepted"]);
export type FindingState = z.infer<typeof findingStateSchema>;

/** How many people changed a file in the time read, by what the lead said of them. */
export const peopleCountSchema = z.object({
  total: z.number().int(),
  left: z.number().int(),
  unsorted: z.number().int(),
});

export const findingSchema = z.object({
  /** Stable while the file stays where it is. */
  key: z.string(),
  kind: findingKindSchema,
  repositoryId: idSchema,
  path: z.string(),
  /** The Area the file belongs to. */
  area: z.string(),
  /** The file on GitLab. Null when the Repository's address is unknown. */
  url: z.string().nullable(),
  lines: z.number().int(),
  /** Changes to the file in the time read. */
  changes: z.number().int(),
  /** Lines added and removed by them. */
  churn: z.number().int(),
  /** How many of those changes were a Fix, and for which bugs. */
  fixes: z.number().int(),
  fixKeys: z.array(z.string()),
  people: peopleCountSchema,
  lastChangedAt: timestampSchema.nullable(),
  /** TODO and FIXME notes in the file as it stands. */
  markers: z.number().int(),
  samples: z.array(z.object({ line: z.number().int(), text: z.string() })),
  /**
   * What teamwise orders hotspots by: how often the file changes, weighted
   * by its size and by the Fixes it needed.
   */
  heat: z.number(),
  state: findingStateSchema,
  /** Why the lead accepted it. */
  reason: z.string().nullable(),
  /** The Jira issue it is tracked by, and where to open it. */
  issueKey: z.string().nullable(),
  issueUrl: z.string().nullable(),
  /** True for an accepted Finding that has got worse since. */
  worsened: z.boolean(),
});
export type Finding = z.infer<typeof findingSchema>;

export const areaDebtSchema = z.object({
  name: z.string(),
  files: z.number().int(),
  lines: z.number().int(),
  changes: z.number().int(),
  fixes: z.number().int(),
  markers: z.number().int(),
  /** Open Findings in it. */
  open: z.number().int(),
});
export type AreaDebt = z.infer<typeof areaDebtSchema>;

export const repositoryDebtSchema = z.object({
  repositoryId: idSchema,
  /** Its Title, or GitLab's name when the lead gave it none. */
  name: z.string(),
  /** Whether `name` is a Title the lead gave. */
  titled: z.boolean(),
  gitlabPath: z.string(),
  webUrl: z.string().nullable(),
  /** Null: not read yet. */
  code: z
    .object({
      branch: z.string(),
      /** Changes in the time read, merges left out. */
      commits: z.number().int(),
      files: z.number().int(),
      lines: z.number().int(),
      lastCommitAt: timestampSchema.nullable(),
    })
    .nullable(),
  /** Why the history could not be read. */
  problem: z.string().nullable(),
  areasProposed: z.boolean(),
  areas: z.array(areaDebtSchema),
  findings: z.array(findingSchema),
});
export type RepositoryDebt = z.infer<typeof repositoryDebtSchema>;

export const debtViewSchema = z.object({
  /** How far back the history was read. */
  windowDays: z.number().int(),
  hotspotChanges: z.number().int(),
  markerCount: z.number().int(),
  projects: z.array(
    z.object({
      projectId: idSchema,
      projectName: z.string(),
      repositories: z.array(repositoryDebtSchema),
    })
  ),
  /** Repositories the lead Excluded from Insights. */
  excluded: z.array(excludedRepositorySchema),
  issues: issueDirectorySchema,
  /** Authors nobody has sorted yet. */
  unsortedAuthors: z.number().int(),
  freshness: z.array(freshnessSchema),
});
export type DebtView = z.infer<typeof debtViewSchema>;

export const acceptFindingSchema = z.object({
  key: z.string().min(1).max(600),
  reason: z.string().trim().min(1, "Say why you accept it").max(500),
});
export type AcceptFinding = z.infer<typeof acceptFindingSchema>;

export const findingKeySchema = z.object({ key: z.string().min(1).max(600) });
export type FindingKey = z.infer<typeof findingKeySchema>;

// ── A Jira issue for a Finding ──────────────────────────────────────────────

/** What a Finding can be turned into, and a first draft to edit. */
export const findingIssueOptionsSchema = z.object({
  key: z.string(),
  path: z.string(),
  /** The Jira projects the issue can go into, with the kinds each takes. */
  projects: z.array(
    z.object({
      key: z.string(),
      name: z.string(),
      issueTypes: z.array(z.string()),
      /** False when Jira says the token's user may not create issues there. */
      mayCreate: z.boolean(),
    })
  ),
  /** Written by teamwise from the Finding's figures, not by a model. */
  draft: z.object({ summary: z.string(), description: z.string() }),
});
export type FindingIssueOptions = z.infer<typeof findingIssueOptionsSchema>;

export const findingIssueInputSchema = z.object({
  key: z.string().min(1).max(600),
  projectKey: z.string().trim().min(1, "Choose a Jira project").max(50),
  issueType: z.string().trim().min(1, "Choose a kind of issue").max(100),
  summary: z.string().trim().min(1, "Give the issue a title").max(255),
  description: z.string().trim().max(20_000),
});
export type FindingIssueInput = z.infer<typeof findingIssueInputSchema>;

export const findingIssueResultSchema = z.object({
  entry: actionLogEntrySchema,
  issueKey: z.string(),
  issueUrl: z.string(),
});
export type FindingIssueResult = z.infer<typeof findingIssueResultSchema>;

/** A model's wording of the issue, for the lead to edit before sending. */
export const findingIssueDraftSchema = z.object({
  summary: z.string(),
  description: z.string(),
  model: z.string(),
});
export type FindingIssueDraft = z.infer<typeof findingIssueDraftSchema>;

// ── Knowledge ───────────────────────────────────────────────────────────────

/**
 * shared: more than one person still here knows the Area. single_owner: one
 * does, and nobody else meaningfully. orphaned: those who knew it have Left.
 * unknown: nothing has been read of it yet.
 */
export const areaStandingSchema = z.enum([
  "shared",
  "single_owner",
  "orphaned",
  "unknown",
]);
export type AreaStanding = z.infer<typeof areaStandingSchema>;

/** One person's Knowledge of one Area. Facts about the code, not a rating. */
export const knowledgeHolderSchema = z.object({
  /** A Member's ID, or the address of an Author who is not one. */
  id: z.string(),
  memberId: idSchema.nullable(),
  name: z.string(),
  /** member, left or unsorted; ignored Authors hold none. */
  standing: authorStandingSchema,
  /** Their part of all the Knowledge of the Area, from 0 to 1. */
  share: z.number(),
  /** Lines of theirs that still stand. */
  lines: z.number().int(),
  /** Merge Requests touching the Area that they were asked to review. */
  reviews: z.number().int(),
  /** When they last changed or reviewed anything in it. */
  lastAt: timestampSchema.nullable(),
});
export type KnowledgeHolder = z.infer<typeof knowledgeHolderSchema>;

export const areaKnowledgeSchema = z.object({
  name: z.string(),
  files: z.number().int(),
  lines: z.number().int(),
  standing: areaStandingSchema,
  /** What it is with nobody taken away, when the view asks "what if". */
  before: areaStandingSchema.nullable(),
  /** The single owner, when there is one. */
  owner: z.object({ id: z.string(), name: z.string() }).nullable(),
  /** The part of the Knowledge held by people who have Left, from 0 to 1. */
  gone: z.number(),
  /** Those holding a meaningful share, largest first. */
  holders: z.array(knowledgeHolderSchema),
});
export type AreaKnowledge = z.infer<typeof areaKnowledgeSchema>;

/** A review that would give a single-owner Area a second person. */
export const reviewSuggestionSchema = z.object({
  repositoryId: idSchema,
  reference: z.string(),
  title: z.string(),
  url: z.string(),
  area: z.string(),
  owner: z.string(),
  suggested: z.object({ memberId: idSchema, name: z.string() }),
  reason: z.string(),
});
export type ReviewSuggestion = z.infer<typeof reviewSuggestionSchema>;

export const repositoryKnowledgeSchema = z.object({
  repositoryId: idSchema,
  /** Its Title, or GitLab's name when the lead gave it none. */
  name: z.string(),
  /** Whether `name` is a Title the lead gave. */
  titled: z.boolean(),
  gitlabPath: z.string(),
  webUrl: z.string().nullable(),
  /** Files whose lines were attributed so far. Null: not read yet. */
  read: z.object({ files: z.number().int(), of: z.number().int() }).nullable(),
  problem: z.string().nullable(),
  areasProposed: z.boolean(),
  areas: z.array(areaKnowledgeSchema),
});
export type RepositoryKnowledge = z.infer<typeof repositoryKnowledgeSchema>;

export const knowledgeViewSchema = z.object({
  ownerSharePercent: z.number().int(),
  secondSharePercent: z.number().int(),
  /** The Member the view is worked out without, when it asks "what if". */
  without: z.object({ memberId: idSchema, name: z.string() }).nullable(),
  /** Members who hold Knowledge of something, for the "what if" picker. */
  members: z.array(z.object({ memberId: idSchema, name: z.string() })),
  projects: z.array(
    z.object({
      projectId: idSchema,
      projectName: z.string(),
      repositories: z.array(repositoryKnowledgeSchema),
    })
  ),
  suggestions: z.array(reviewSuggestionSchema),
  /** Repositories the lead Excluded from Insights. */
  excluded: z.array(excludedRepositorySchema),
  unsortedAuthors: z.number().int(),
  freshness: z.array(freshnessSchema),
});
export type KnowledgeView = z.infer<typeof knowledgeViewSchema>;
