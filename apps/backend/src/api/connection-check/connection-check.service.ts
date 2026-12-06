import { randomUUID } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";

import {
  connectionCheckReportSchema,
  type ConnectionCheckReport,
} from "@teamwise/contracts";

import { readExclusions } from "../../collect/workspace";
import type { AppConfig } from "../../config/config";
import { APP_CONFIG } from "../../config/config.module";
import { RepositoryClones } from "../../integrations/git/repository-clones";
import { GitlabClient } from "../../integrations/gitlab/gitlab.client";
import { JiraClient } from "../../integrations/jira/jira.client";
import { LlmClient } from "../../integrations/llm/llm.client";
import { PrismaService } from "../../shared/prisma/prisma.service";
import { pingRedis } from "../../shared/redis.probe";
import { ProjectsService } from "../projects/projects.service";
import { SettingsService } from "../settings/settings.service";
import {
  ConnectionCheckRunner,
  type CheckTargets,
  type ConfirmedTarget,
} from "./connection-check.runner";

/** How many past runs are kept. */
const KEEP_RUNS = 20;

@Injectable()
export class ConnectionCheckService {
  private running: Promise<ConnectionCheckReport> | null = null;

  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly prisma: PrismaService,
    private readonly jira: JiraClient,
    private readonly gitlab: GitlabClient,
    private readonly clones: RepositoryClones,
    private readonly llm: LlmClient,
    private readonly settings: SettingsService,
    private readonly projects: ProjectsService
  ) {}

  /** Runs the whole check. A second request while one runs gets the same run. */
  run(): Promise<ConnectionCheckReport> {
    this.running ??= this.execute().finally(() => {
      this.running = null;
    });
    return this.running;
  }

  async latest(): Promise<ConnectionCheckReport | null> {
    const run = await this.prisma.connectionCheckRun.findFirst({
      orderBy: { startedAt: "desc" },
    });
    if (!run) return null;
    // A report saved by an older version may no longer fit; treat it as absent.
    const parsed = connectionCheckReportSchema.safeParse(run.report);
    return parsed.success ? parsed.data : null;
  }

  private async execute(): Promise<ConnectionCheckReport> {
    const startedAt = new Date();
    const confirmed: ConfirmedTarget[] = [];
    const runner = new ConnectionCheckRunner({
      mode: this.config.integrations.mode,
      jira: this.jira,
      gitlab: this.gitlab,
      clones: this.clones,
      llm: this.llm,
      llmDefaultModel: await this.chosenModel(),
      jiraQaField: this.config.integrations.jiraQaField,
      probes: {
        database: async () => {
          await this.prisma.$queryRaw`SELECT 1`;
        },
        redis: () => pingRedis(this.config.redis),
      },
      onConfirmed: (target) => confirmed.push(target),
    });

    const results = await runner.run(await this.loadTargets());
    await this.recordConfirmed(confirmed);
    const finishedAt = new Date();

    const totals = { pass: 0, warn: 0, fail: 0, skipped: 0 };
    for (const result of results) totals[result.status] += 1;

    const report: ConnectionCheckReport = {
      id: randomUUID(),
      mode: this.config.integrations.mode,
      startedAt: startedAt.toISOString(),
      finishedAt: finishedAt.toISOString(),
      totals,
      results,
    };

    await this.save(report, startedAt, finishedAt);
    return report;
  }

  /** The model picked in Settings, else the one named in .env. */
  private async chosenModel(): Promise<string | null> {
    const fallback = this.config.integrations.llm.defaultModel;
    try {
      return (await this.settings.get()).aiModel ?? fallback;
    } catch {
      return fallback;
    }
  }

  /**
   * Saves what Jira and GitLab said about each Jira Source and Repository
   * that answered. The report matters more: one that cannot be saved (it
   * was removed meanwhile, or the database is down) is left as it was.
   */
  private async recordConfirmed(confirmed: ConfirmedTarget[]) {
    for (const target of confirmed) {
      try {
        if (target.type === "jiraSource") {
          await this.projects.jiraSourceConfirmed(target.id, target.name);
        } else {
          await this.projects.repositoryConfirmed(target.id, target.project);
        }
      } catch {
        // Its row in the report already says it was read.
      }
    }
  }

  /** The report matters more than its history: a failed save does not lose it. */
  private async save(
    report: ConnectionCheckReport,
    startedAt: Date,
    finishedAt: Date
  ) {
    try {
      await this.prisma.connectionCheckRun.create({
        data: {
          id: report.id,
          mode: report.mode,
          startedAt,
          finishedAt,
          report,
        },
      });
      const stale = await this.prisma.connectionCheckRun.findMany({
        orderBy: { startedAt: "desc" },
        skip: KEEP_RUNS,
        select: { id: true },
      });
      if (stale.length > 0) {
        await this.prisma.connectionCheckRun.deleteMany({
          where: { id: { in: stale.map((run) => run.id) } },
        });
      }
    } catch {
      // The database check row in the report already says the database is down.
    }
  }

  private async loadTargets(): Promise<CheckTargets> {
    try {
      const [jiraSources, repositories] = await Promise.all([
        this.prisma.jiraSource.findMany({
          include: { project: { select: { name: true } } },
          orderBy: [{ project: { name: "asc" } }, { name: "asc" }],
        }),
        this.prisma.repository.findMany({
          include: {
            project: { select: { name: true } },
            environments: { orderBy: { position: "asc" } },
            deploymentPaths: { include: { source: true, target: true } },
          },
          orderBy: [
            { project: { name: "asc" } },
            { position: "asc" },
            { name: "asc" },
          ],
        }),
      ]);
      return {
        jiraSources: jiraSources.map((source) => ({
          id: source.id,
          kind: source.kind,
          externalId: source.externalId,
          name: source.name,
          projectName: source.project.name,
        })),
        repositories: repositories.map((repository) => ({
          id: repository.id,
          name: repository.title ?? repository.name,
          gitlabPath: repository.gitlabPath,
          gitlabProjectId: repository.gitlabProjectId,
          coverageBranch: repository.coverageBranch,
          projectName: repository.project.name,
          excluded: readExclusions(repository.excluded),
          environments: repository.environments.map(({ name, branch }) => ({
            name,
            branch,
          })),
          deploymentPaths: repository.deploymentPaths
            .sort(
              (a, b) =>
                a.source.position - b.source.position ||
                a.target.position - b.target.position
            )
            .map((path) => ({
              source: { name: path.source.name, branch: path.source.branch },
              target: { name: path.target.name, branch: path.target.branch },
            })),
        })),
      };
    } catch {
      // With the database down the system-level checks still run.
      return { jiraSources: [], repositories: [] };
    }
  }
}
