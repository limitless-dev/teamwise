import { ConflictException, Injectable } from "@nestjs/common";

import {
  disciplineSchema,
  type Member,
  type MemberData,
} from "@teamwise/contracts";

import type { Prisma } from "../../generated/prisma/client";
import { PrismaService } from "../../shared/prisma/prisma.service";

const include = {
  teams: {
    include: {
      team: { include: { project: { select: { id: true, name: true } } } },
    },
  },
} satisfies Prisma.MemberInclude;

type MemberRow = Prisma.MemberGetPayload<{ include: typeof include }>;

function toMember(row: MemberRow): Member {
  return {
    id: row.id,
    displayName: row.displayName,
    jiraUsername: row.jiraUsername,
    gitlabUsername: row.gitlabUsername,
    // Stored as text, so a value from another version is simply not read.
    disciplines: row.disciplines.flatMap((stored) => {
      const known = disciplineSchema.safeParse(stored);
      return known.success ? [known.data] : [];
    }),
    teams: row.teams
      .map(({ team }) => ({
        id: team.id,
        name: team.name,
        projectId: team.project.id,
        projectName: team.project.name,
      }))
      .sort(
        (a, b) =>
          a.projectName.localeCompare(b.projectName) ||
          a.name.localeCompare(b.name)
      ),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

@Injectable()
export class MembersService {
  constructor(private readonly prisma: PrismaService) {}

  async list(): Promise<Member[]> {
    const rows = await this.prisma.member.findMany({
      include,
      orderBy: { displayName: "asc" },
    });
    return rows.map(toMember);
  }

  async create(data: MemberData): Promise<Member> {
    await this.assertUsernamesFree(data);
    const row = await this.prisma.member.create({ data, include });
    return toMember(row);
  }

  async update(id: string, data: MemberData): Promise<Member> {
    await this.assertUsernamesFree(data, id);
    const row = await this.prisma.member.update({
      where: { id },
      data,
      include,
    });
    return toMember(row);
  }

  async remove(id: string): Promise<void> {
    await this.prisma.member.delete({ where: { id } });
  }

  /** One person per username: says which Member already has it. */
  private async assertUsernamesFree(data: MemberData, exceptId?: string) {
    for (const [field, system] of [
      ["jiraUsername", "Jira"],
      ["gitlabUsername", "GitLab"],
    ] as const) {
      const username = data[field];
      if (!username) continue;
      const holder = await this.prisma.member.findFirst({
        where: {
          [field]: username,
          ...(exceptId ? { NOT: { id: exceptId } } : {}),
        },
      });
      if (holder) {
        throw new ConflictException({
          statusCode: 409,
          code: "username_taken",
          message: `${holder.displayName} already has the ${system} username "${username}".`,
          issues: [
            { path: field, message: `Already used by ${holder.displayName}` },
          ],
        });
      }
    }
  }
}
