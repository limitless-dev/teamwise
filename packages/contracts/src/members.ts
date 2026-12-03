import { z } from "zod";

import { idSchema, optionalText, timestampSchema } from "./common";

export const memberSchema = z.object({
  id: idSchema,
  displayName: z.string(),
  jiraUsername: z.string().nullable(),
  gitlabUsername: z.string().nullable(),
  /** Names of the Teams this Member belongs to, with their Project. */
  teams: z.array(
    z.object({
      id: idSchema,
      name: z.string(),
      projectId: idSchema,
      projectName: z.string(),
    })
  ),
  createdAt: timestampSchema,
  updatedAt: timestampSchema,
});
export type Member = z.infer<typeof memberSchema>;

export const memberInputSchema = z.object({
  displayName: z.string().trim().min(1, "Enter a name").max(120),
  jiraUsername: optionalText(120),
  gitlabUsername: optionalText(120),
});
export type MemberInput = z.input<typeof memberInputSchema>;
export type MemberData = z.output<typeof memberInputSchema>;
