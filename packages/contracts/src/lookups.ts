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
