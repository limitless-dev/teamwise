import { z } from "zod";

import { idSchema, optionalText, timestampSchema } from "./common";

/** The parts of a story a Member can take on. */
export const DISCIPLINES = ["frontend", "backend"] as const;
export const disciplineSchema = z.enum(DISCIPLINES);
export type Discipline = z.infer<typeof disciplineSchema>;

export const DISCIPLINE_LABELS: Record<Discipline, string> = {
  frontend: "Frontend",
  backend: "Backend",
};

/** Each Discipline once, in the order they are always listed. */
const disciplinesSchema = z
  .array(disciplineSchema)
  .default([])
  .transform((chosen) => DISCIPLINES.filter((one) => chosen.includes(one)));

export const memberSchema = z.object({
  id: idSchema,
  displayName: z.string(),
  jiraUsername: z.string().nullable(),
  gitlabUsername: z.string().nullable(),
  /** What this Member works on. Empty until the lead says. */
  disciplines: z.array(disciplineSchema).default([]),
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
  disciplines: disciplinesSchema,
});
export type MemberInput = z.input<typeof memberInputSchema>;
export type MemberData = z.output<typeof memberInputSchema>;
