import { Injectable } from "@nestjs/common";
import type { ZodType } from "zod";

import {
  collectionProblemSchema,
  type CollectionProblem,
  type IntegrationMode,
  type PollingKind,
} from "@teamwise/contracts";

import { PrismaService } from "../shared/prisma/prisma.service";

export type SnapshotMeta = {
  fetchedAt: Date | null;
  durationMs: number | null;
  problems: CollectionProblem[];
  lastError: string | null;
};

const problemsSchema = collectionProblemSchema.array();

/** Where the mode the stored data came from is remembered. */
const MODE_KEY = "collected-mode";

/** Where each kind of collected data is kept between refreshes. */
@Injectable()
export class SnapshotStore {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Simulated and live data must never mix: a screen in live mode showing
   * what the simulator said, or the Activity list showing writes that only
   * ever reached the simulator, would mislead. So when the mode differs
   * from the one the stored data came from, everything collected or written
   * under the old mode is forgotten. Projects and settings are kept.
   */
  async forgetOtherMode(mode: IntegrationMode): Promise<boolean> {
    const row = await this.prisma.appSetting.findUnique({
      where: { key: MODE_KEY },
    });
    if (row?.value === mode) return false;
    await this.prisma.$transaction([
      this.prisma.snapshot.deleteMany(),
      this.prisma.pipelineRun.deleteMany(),
      this.prisma.aiNote.deleteMany(),
      this.prisma.actionLog.deleteMany(),
      this.prisma.attentionDismissal.deleteMany(),
      // Authors and Findings come from the history that was read.
      this.prisma.author.deleteMany(),
      this.prisma.findingState.deleteMany(),
      this.prisma.appSetting.upsert({
        where: { key: MODE_KEY },
        create: { key: MODE_KEY, value: mode },
        update: { value: mode },
      }),
    ]);
    return row !== null;
  }

  /** The stored data, or null when there is none or it no longer fits. */
  async read<T>(kind: PollingKind, schema: ZodType<T>): Promise<T | null> {
    const row = await this.prisma.snapshot.findUnique({ where: { kind } });
    if (!row?.data) return null;
    const parsed = schema.safeParse(row.data);
    return parsed.success ? parsed.data : null;
  }

  async meta(): Promise<Map<string, SnapshotMeta>> {
    const rows = await this.prisma.snapshot.findMany({
      select: {
        kind: true,
        fetchedAt: true,
        durationMs: true,
        problems: true,
        lastError: true,
      },
    });
    return new Map(
      rows.map((row) => {
        const problems = problemsSchema.safeParse(row.problems);
        return [
          row.kind,
          {
            fetchedAt: row.fetchedAt,
            durationMs: row.durationMs,
            problems: problems.success ? problems.data : [],
            lastError: row.lastError,
          },
        ];
      })
    );
  }

  async write(
    kind: PollingKind,
    result: { data: unknown; problems: CollectionProblem[]; durationMs: number }
  ) {
    const now = new Date();
    const fields = {
      data: result.data as object,
      problems: result.problems,
      fetchedAt: now,
      attemptedAt: now,
      durationMs: result.durationMs,
      lastError: null,
    };
    await this.prisma.snapshot.upsert({
      where: { kind },
      create: { kind, ...fields },
      update: fields,
    });
  }

  /**
   * A system was out during the refresh. The last good data stays, with its
   * age, and the problems are recorded beside it. False when there is no
   * earlier data to keep.
   */
  async keep(
    kind: PollingKind,
    result: { problems: CollectionProblem[]; durationMs: number }
  ): Promise<boolean> {
    const row = await this.prisma.snapshot.findUnique({
      where: { kind },
      select: { fetchedAt: true },
    });
    if (!row?.fetchedAt) return false;
    await this.prisma.snapshot.update({
      where: { kind },
      data: {
        problems: result.problems,
        attemptedAt: new Date(),
        durationMs: result.durationMs,
        lastError: null,
      },
    });
    return true;
  }

  /** The refresh failed as a whole: the last good data stays. */
  async fail(kind: PollingKind, message: string, durationMs: number) {
    const fields = { attemptedAt: new Date(), durationMs, lastError: message };
    await this.prisma.snapshot.upsert({
      where: { kind },
      create: { kind, ...fields },
      update: fields,
    });
  }
}
