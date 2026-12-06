import { z } from "zod";

/** A GitLab repository offered while adding a Repository to a Project. */
export const gitlabProjectLookupSchema = z.object({
  id: z.number().int(),
  pathWithNamespace: z.string(),
  name: z.string(),
  webUrl: z.string(),
  defaultBranch: z.string().nullable(),
});
export type GitlabProjectLookup = z.infer<typeof gitlabProjectLookupSchema>;

export const gitlabBranchLookupSchema = z.object({
  name: z.string(),
  isDefault: z.boolean(),
});
export type GitlabBranchLookup = z.infer<typeof gitlabBranchLookupSchema>;

export const jiraProjectLookupSchema = z.object({
  key: z.string(),
  name: z.string(),
});
export type JiraProjectLookup = z.infer<typeof jiraProjectLookupSchema>;

export const jiraBoardLookupSchema = z.object({
  id: z.number().int(),
  name: z.string(),
  type: z.string(),
});
export type JiraBoardLookup = z.infer<typeof jiraBoardLookupSchema>;

export const llmModelLookupSchema = z.object({
  id: z.string(),
  ownedBy: z.string().nullable(),
});
export type LlmModelLookup = z.infer<typeof llmModelLookupSchema>;

/** The two systems a Member has a username in. */
export const personSystemSchema = z.enum(["jira", "gitlab"]);
export type PersonSystem = z.infer<typeof personSystemSchema>;

/** How one system knows a person. */
export const personAccountSchema = z.object({
  username: z.string(),
  displayName: z.string(),
  /** Whether that system has an avatar for them that teamwise can show. */
  hasAvatar: z.boolean(),
});
export type PersonAccount = z.infer<typeof personAccountSchema>;

/**
 * A person found in Jira, GitLab or both, offered while adding a Member.
 * The two accounts are put together when they evidently belong to one
 * person; otherwise each account is a person of its own.
 */
export const personLookupSchema = z.object({
  displayName: z.string(),
  jira: personAccountSchema.nullable(),
  gitlab: personAccountSchema.nullable(),
});
export type PersonLookup = z.infer<typeof personLookupSchema>;

/** The fewest characters a people search is sent with. */
export const PEOPLE_SEARCH_MIN_LENGTH = 2;

export const peopleLookupSchema = z.object({
  people: z.array(personLookupSchema),
  /** A system whose people could not be searched, in its own words. */
  problems: z.array(
    z.object({ system: personSystemSchema, message: z.string() })
  ),
});
export type PeopleLookup = z.infer<typeof peopleLookupSchema>;
