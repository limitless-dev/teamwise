import { z } from "zod";

import { idSchema, optionalText, timestampSchema } from "./common";

// ── Teams ───────────────────────────────────────────────────────────────────

export const teamSchema = z.object({
  id: idSchema,
  name: z.string(),
  memberIds: z.array(idSchema),
});
export type Team = z.infer<typeof teamSchema>;

export const teamInputSchema = z.object({
  name: z.string().trim().min(1, "Enter a name").max(120),
  memberIds: z.array(idSchema).max(200).default([]),
});
export type TeamInput = z.input<typeof teamInputSchema>;
export type TeamData = z.output<typeof teamInputSchema>;

// ── Jira Sources ────────────────────────────────────────────────────────────

/** PROJECT: a Jira project key such as "ATLAS". BOARD: a numeric board ID. */
export const jiraSourceKindSchema = z.enum(["PROJECT", "BOARD"]);
export type JiraSourceKind = z.infer<typeof jiraSourceKindSchema>;

export const jiraSourceSchema = z.object({
  id: idSchema,
  kind: jiraSourceKindSchema,
  /** The project key or the board ID, as typed. */
  externalId: z.string(),
  /** The name Jira reports, or the external ID when never verified. */
  name: z.string(),
  /** When Jira last confirmed this source exists. Null: never confirmed. */
  verifiedAt: timestampSchema.nullable(),
});
export type JiraSource = z.infer<typeof jiraSourceSchema>;

export const jiraSourceInputSchema = z
  .object({
    kind: jiraSourceKindSchema,
    externalId: z.string().trim().min(1, "Enter a key or ID").max(60),
    /** Save even when Jira cannot confirm the source exists. */
    allowUnverified: z.boolean().default(false),
  })
  .superRefine((value, context) => {
    if (value.kind === "BOARD" && !/^\d+$/.test(value.externalId)) {
      context.addIssue({
        code: "custom",
        path: ["externalId"],
        message: "A board ID is a number",
      });
    }
    if (
      value.kind === "PROJECT" &&
      !/^[A-Za-z][A-Za-z0-9_]*$/.test(value.externalId)
    ) {
      context.addIssue({
        code: "custom",
        path: ["externalId"],
        message: "A project key starts with a letter and has no spaces",
      });
    }
  });
export type JiraSourceInput = z.input<typeof jiraSourceInputSchema>;
export type JiraSourceData = z.output<typeof jiraSourceInputSchema>;

// ── What a Repository can be Excluded from ───────────────────────────────────

/**
 * The things teamwise reads for a Repository, each of which the lead can
 * take it out of. One per screen; what a screen feeds (attention, the
 * timeline, AI notes) goes with it.
 */
export const EXCLUSIONS = [
  {
    key: "mergeRequests",
    label: "Merge Requests",
    hint: "Its Merge Requests, and with them its Deployments and Merge downs on the timeline.",
  },
  {
    key: "environments",
    label: "Environments",
    hint: "The pipelines on its Environment branches and its Gaps.",
  },
  {
    key: "releases",
    label: "Releases",
    hint: "Its tags and what sits unreleased on its production branch.",
  },
  {
    key: "tests",
    label: "Unit tests",
    hint: "Its test report and coverage. The trend kept so far stays.",
  },
  {
    key: "vulnerabilities",
    label: "Vulnerabilities",
    hint: "What GitLab's dependency scanning found in it.",
  },
  {
    key: "insights",
    label: "Insights",
    hint: "The clone behind Technical debt and Knowledge. Its Areas and the states of its Findings stay.",
  },
] as const;

export const exclusionSchema = z.enum(
  EXCLUSIONS.map(({ key }) => key) as [
    (typeof EXCLUSIONS)[number]["key"],
    ...(typeof EXCLUSIONS)[number]["key"][],
  ]
);
export type Exclusion = z.infer<typeof exclusionSchema>;

/** A set of exclusions as sent: each once, in the order of `EXCLUSIONS`. */
const exclusionsInput = z
  .array(exclusionSchema)
  .max(EXCLUSIONS.length)
  .transform((chosen) =>
    EXCLUSIONS.map(({ key }) => key).filter((key) => chosen.includes(key))
  );

// ── Categories ──────────────────────────────────────────────────────────────

/** A sort of Repository the lead tells apart, such as Frontend or Backend. */
export const categorySchema = z.object({
  id: idSchema,
  name: z.string(),
  /** What a Repository given this Category starts Excluded from. */
  startsWithout: z.array(exclusionSchema),
});
export type Category = z.infer<typeof categorySchema>;

export const categoryInputSchema = z.object({
  name: z.string().trim().min(1, "Enter a name").max(40),
  startsWithout: exclusionsInput.default([]),
});
export type CategoryInput = z.input<typeof categoryInputSchema>;
export type CategoryData = z.output<typeof categoryInputSchema>;

/** Every Category, in the order the lead wants them listed. */
export const categoryOrderSchema = z.object({
  categoryIds: z.array(idSchema).max(200),
});
export type CategoryOrder = z.infer<typeof categoryOrderSchema>;

/** What giving a Category's starting exclusions to its Repositories changed. */
export const categoryAppliedSchema = z.object({
  /** How many Repositories were Excluded from something more. */
  changed: z.number().int(),
});
export type CategoryApplied = z.infer<typeof categoryAppliedSchema>;

// ── Repositories, Environments, Deployment Paths ─────────────────────────────

const branchName = z
  .string()
  .trim()
  .min(1, "Enter a branch")
  .max(200)
  .regex(/^\S+$/, "A branch name has no spaces");

export const environmentSchema = z.object({
  id: idSchema,
  name: z.string(),
  branch: z.string(),
  /** The Environment whose tags are Releases. At most one per Repository. */
  isProduction: z.boolean(),
  position: z.number().int(),
});
export type Environment = z.infer<typeof environmentSchema>;

export const deploymentPathSchema = z.object({
  id: idSchema,
  sourceEnvironmentId: idSchema,
  targetEnvironmentId: idSchema,
});
export type DeploymentPath = z.infer<typeof deploymentPathSchema>;

export const repositorySchema = z.object({
  id: idSchema,
  /** Full GitLab path, e.g. "atlas/backend". */
  gitlabPath: z.string(),
  gitlabProjectId: z.number().int().nullable(),
  /** GitLab's own name for it, read again at every check. */
  name: z.string(),
  /** The lead's own name for it. Null: it goes by GitLab's. */
  title: z.string().nullable(),
  webUrl: z.string().nullable(),
  defaultBranch: z.string().nullable(),
  /** Branch whose pipelines carry the coverage figure. */
  coverageBranch: z.string(),
  /** Its Categories, in the order of the lead's list. */
  categoryIds: z.array(idSchema),
  /** What teamwise does not read for it. */
  excluded: z.array(exclusionSchema),
  /** When GitLab last confirmed this repository exists. Null: never. */
  verifiedAt: timestampSchema.nullable(),
  environments: z.array(environmentSchema),
  deploymentPaths: z.array(deploymentPathSchema),
});
export type Repository = z.infer<typeof repositorySchema>;

/** What a Repository is called on a screen: its Title, else GitLab's name. */
export const repositoryNameOf = (repository: {
  title: string | null;
  name: string;
}) => repository.title ?? repository.name;

export const repositoryInputSchema = z.object({
  gitlabPath: z
    .string()
    .trim()
    .min(1, "Enter the repository path")
    .max(300)
    .regex(
      /^[^\s/]+(\/[^\s/]+)+$/,
      'Use the full path, such as "group/repository"'
    ),
  /** Left out: the default from Settings is used. */
  coverageBranch: branchName.optional(),
  /** Save even when GitLab cannot confirm the repository exists. */
  allowUnverified: z.boolean().default(false),
});
export type RepositoryInput = z.input<typeof repositoryInputSchema>;
export type RepositoryData = z.output<typeof repositoryInputSchema>;

/** Everything the lead says of a Repository in its Edit form, saved whole. */
export const repositoryUpdateSchema = z.object({
  /** Empty: back to GitLab's name. */
  title: optionalText(80),
  categoryIds: z.array(idSchema).max(50),
  coverageBranch: branchName,
  excluded: exclusionsInput,
});
export type RepositoryUpdateInput = z.input<typeof repositoryUpdateSchema>;
export type RepositoryUpdate = z.output<typeof repositoryUpdateSchema>;

/** Every Repository of one Project, in the order the lead wants them listed. */
export const repositoryOrderSchema = z.object({
  repositoryIds: z.array(idSchema).max(500),
});
export type RepositoryOrder = z.infer<typeof repositoryOrderSchema>;

/**
 * Every Repository as the screens name it, with its Categories and what it
 * is Excluded from, and the lead's list of Categories. Screens lay Category
 * badges, grouping and filters over their own data with it.
 */
export const repositoryDirectorySchema = z.object({
  /** In the lead's order. */
  categories: z.array(categorySchema),
  /** By Project, then in the lead's order. */
  repositories: z.array(
    z.object({
      repositoryId: idSchema,
      projectId: idSchema,
      projectName: z.string(),
      /** Its Title, or GitLab's name when it has none. */
      name: z.string(),
      /** Whether `name` is a Title the lead gave. */
      titled: z.boolean(),
      gitlabPath: z.string(),
      categoryIds: z.array(idSchema),
      excluded: z.array(exclusionSchema),
    })
  ),
});
export type RepositoryDirectory = z.infer<typeof repositoryDirectorySchema>;
export type ListedRepository = RepositoryDirectory["repositories"][number];

/** A Repository left off a screen because the lead Excluded it from it. */
export const excludedRepositorySchema = z.object({
  repositoryId: idSchema,
  projectId: idSchema,
  name: z.string(),
});
export type ExcludedRepository = z.infer<typeof excludedRepositorySchema>;

const environmentName = z.string().trim().min(1, "Enter a name").max(60);

/**
 * The whole set of Environments and Deployment Paths of one Repository,
 * replaced in one step. Paths refer to Environments by name.
 */
export const repositoryFlowInputSchema = z
  .object({
    environments: z
      .array(
        z.object({
          name: environmentName,
          branch: branchName,
          isProduction: z.boolean().default(false),
        })
      )
      .max(20),
    deploymentPaths: z
      .array(z.object({ source: environmentName, target: environmentName }))
      .max(60),
  })
  .superRefine((value, context) => {
    const names = new Set<string>();
    const branches = new Set<string>();
    value.environments.forEach((environment, index) => {
      const name = environment.name.toLowerCase();
      if (names.has(name)) {
        context.addIssue({
          code: "custom",
          path: ["environments", index, "name"],
          message: "Two Environments have this name",
        });
      }
      names.add(name);
      if (branches.has(environment.branch)) {
        context.addIssue({
          code: "custom",
          path: ["environments", index, "branch"],
          message: "Two Environments use this branch",
        });
      }
      branches.add(environment.branch);
    });
    if (value.environments.filter((e) => e.isProduction).length > 1) {
      context.addIssue({
        code: "custom",
        path: ["environments"],
        message: "Only one Environment can be production",
      });
    }
    const seen = new Set<string>();
    value.deploymentPaths.forEach((path, index) => {
      const source = path.source.toLowerCase();
      const target = path.target.toLowerCase();
      for (const [field, name] of [
        ["source", source],
        ["target", target],
      ] as const) {
        if (!names.has(name)) {
          context.addIssue({
            code: "custom",
            path: ["deploymentPaths", index, field],
            message: "This is not one of the Environments above",
          });
        }
      }
      if (source === target) {
        context.addIssue({
          code: "custom",
          path: ["deploymentPaths", index, "target"],
          message: "A path needs two different Environments",
        });
      }
      const key = `${source}→${target}`;
      if (seen.has(key)) {
        context.addIssue({
          code: "custom",
          path: ["deploymentPaths", index, "target"],
          message: "This path is listed twice",
        });
      }
      seen.add(key);
    });
  });
export type RepositoryFlowInput = z.input<typeof repositoryFlowInputSchema>;
export type RepositoryFlowData = z.output<typeof repositoryFlowInputSchema>;

/**
 * The flow most Repositories follow, offered as a starting point when
 * setting one up. master is production; preprod is fed from master.
 */
export const STANDARD_FLOW: RepositoryFlowData = {
  environments: [
    { name: "develop", branch: "develop", isProduction: false },
    { name: "test", branch: "test", isProduction: false },
    { name: "poc", branch: "poc", isProduction: false },
    { name: "stage", branch: "stage", isProduction: false },
    { name: "master", branch: "master", isProduction: true },
    { name: "preprod", branch: "preprod", isProduction: false },
  ],
  deploymentPaths: [
    { source: "develop", target: "test" },
    { source: "test", target: "poc" },
    { source: "test", target: "stage" },
    { source: "stage", target: "master" },
    { source: "master", target: "preprod" },
  ],
};

// ── Projects ────────────────────────────────────────────────────────────────

export const projectSummarySchema = z.object({
  id: idSchema,
  name: z.string(),
  description: z.string().nullable(),
  counts: z.object({
    teams: z.number().int(),
    jiraSources: z.number().int(),
    repositories: z.number().int(),
  }),
  createdAt: timestampSchema,
  updatedAt: timestampSchema,
});
export type ProjectSummary = z.infer<typeof projectSummarySchema>;

export const projectDetailSchema = z.object({
  id: idSchema,
  name: z.string(),
  description: z.string().nullable(),
  teams: z.array(teamSchema),
  jiraSources: z.array(jiraSourceSchema),
  repositories: z.array(repositorySchema),
  createdAt: timestampSchema,
  updatedAt: timestampSchema,
});
export type ProjectDetail = z.infer<typeof projectDetailSchema>;

export const projectInputSchema = z.object({
  name: z.string().trim().min(1, "Enter a name").max(120),
  description: optionalText(500),
});
export type ProjectInput = z.input<typeof projectInputSchema>;
export type ProjectData = z.output<typeof projectInputSchema>;
