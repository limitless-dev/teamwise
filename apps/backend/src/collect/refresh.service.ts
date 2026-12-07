import {
  Inject,
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from "@nestjs/common";
import { Queue, Worker } from "bullmq";

import {
  POLLING_KINDS,
  type Freshness,
  type PollingKind,
  type RefreshStatus,
} from "@teamwise/contracts";

import { SettingsService } from "../api/settings/settings.service";
import type { AppConfig } from "../config/config";
import { APP_CONFIG } from "../config/config.module";
import { RepositoryClones } from "../integrations/git/repository-clones";
import { PrismaService } from "../shared/prisma/prisma.service";
import { pingRedis } from "../shared/redis.probe";
import { AttentionCollector } from "./attention.collector";
import { CodeCollector } from "./code.collector";
import type { Collector } from "./collector";
import { GapsCollector } from "./gaps.collector";
import { MergeRequestsCollector } from "./merge-requests.collector";
import { PipelinesCollector } from "./pipelines.collector";
import { ReleasesCollector } from "./releases.collector";
import { SnapshotStore } from "./snapshot.store";
import { SprintsCollector } from "./sprints.collector";
import { TestsCollector } from "./tests.collector";
import { VulnerabilitiesCollector } from "./vulnerabilities.collector";
import { loadWorkspace } from "./workspace";

const QUEUE = "teamwise-refresh";
const ALL_KINDS = POLLING_KINDS.map(({ kind }) => kind);

/**
 * Keeps the collected data current. Each kind of data is refreshed on its
 * own interval (Settings > Refresh) by a repeating job in Redis, and can be
 * refreshed at once on request. A kind is never collected twice at the same
 * time, whoever asks.
 */
@Injectable()
export class RefreshService
  implements OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger("Refresh");
  private readonly inFlight = new Map<PollingKind, Promise<void>>();
  /** The collection that follows the one under way, per kind: see `runFresh`. */
  private readonly following = new Map<PollingKind, Promise<void>>();
  /** What writes asked to be collected again and is not stored yet. */
  private readonly owed = new Set<Promise<void>>();
  private readonly collectors: Record<PollingKind, Collector<unknown>>;
  private scheduler: RefreshStatus["scheduler"] = "off";
  private queue: Queue | null = null;
  private worker: Worker | null = null;
  private soon: NodeJS.Timeout | null = null;

  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly prisma: PrismaService,
    private readonly snapshots: SnapshotStore,
    private readonly settings: SettingsService,
    attention: AttentionCollector,
    pipelines: PipelinesCollector,
    mergeRequests: MergeRequestsCollector,
    sprints: SprintsCollector,
    gaps: GapsCollector,
    releases: ReleasesCollector,
    coverage: TestsCollector,
    vulnerabilities: VulnerabilitiesCollector,
    code: CodeCollector,
    private readonly clones: RepositoryClones
  ) {
    this.collectors = {
      attention,
      pipelines,
      mergeRequests,
      sprints,
      gaps,
      releases,
      coverage,
      vulnerabilities,
      code,
    };
  }

  async onApplicationBootstrap() {
    const { mode } = this.config.integrations;
    try {
      // Whatever was cloned under the other mode goes with it.
      await this.clones.removeOtherMode();
      if (await this.snapshots.forgetOtherMode(mode)) {
        this.logger.log(
          `Integration mode is now ${mode}: data collected under the other mode was cleared.`
        );
      }
    } catch (error) {
      this.logger.warn(
        `Could not check which mode the stored data came from: ${error instanceof Error ? error.message : String(error)}`
      );
    }
    if (!this.config.polling.enabled) return;
    void this.start();
  }

  async onApplicationShutdown() {
    if (this.soon) clearTimeout(this.soon);
    await this.worker?.close().catch(() => undefined);
    await this.queue?.close().catch(() => undefined);
  }

  private async start() {
    try {
      // Checked first: the queue library waits for ever on a Redis that is
      // not there, where this fails fast.
      await pingRedis(this.config.redis);
      const connection = {
        host: this.config.redis.host,
        port: this.config.redis.port,
        password: this.config.redis.password ?? undefined,
        maxRetriesPerRequest: null,
      };
      this.queue = new Queue(QUEUE, { connection });
      this.queue.on("error", (error) => this.onQueueError(error));
      this.worker = new Worker(
        QUEUE,
        async (job) => {
          if ((ALL_KINDS as string[]).includes(job.name)) {
            await this.run(job.name as PollingKind);
          }
        },
        { connection, concurrency: 2 }
      );
      this.worker.on("error", (error) => this.onQueueError(error));
      await this.reschedule();
      this.scheduler = "running";
      this.logger.log("Scheduled refreshes are running.");
    } catch (error) {
      this.scheduler = "unavailable";
      this.logger.warn(
        `Scheduled refreshes are off because Redis could not be reached (${error instanceof Error ? error.message : String(error)}). Data refreshes only when asked. Start the containers and restart.`
      );
    }
    // Whatever the scheduler's state, start with current data. A moment
    // later, so the server is listening: in simulated mode the collectors
    // call this very process.
    this.soon = setTimeout(() => {
      this.soon = null;
      void this.runAll();
    }, 1000);
  }

  private onQueueError(error: Error) {
    if (this.scheduler === "running") {
      this.scheduler = "unavailable";
      this.logger.warn(`The refresh queue lost Redis: ${error.message}`);
    }
  }

  /** Applies the intervals from Settings to the repeating jobs. */
  async reschedule() {
    if (!this.queue) return;
    const { polling } = await this.settings.get();
    for (const kind of ALL_KINDS) {
      await this.queue.upsertJobScheduler(
        kind,
        { every: polling[kind] * 1000 },
        { name: kind, opts: { removeOnComplete: true, removeOnFail: 20 } }
      );
    }
  }

  /** Collects one kind now. Joins the collection already under way, if any. */
  run(kind: PollingKind): Promise<void> {
    let running = this.inFlight.get(kind);
    if (!running) {
      running = this.execute(kind).finally(() => this.inFlight.delete(kind));
      this.inFlight.set(kind, running);
    }
    return running;
  }

  /**
   * Collects one kind from a reading that starts now. A collection already
   * under way may have read Jira or GitLab before the change that prompted
   * this one, so it is let finish and another follows it: one, however many
   * ask meanwhile.
   */
  private runFresh(kind: PollingKind): Promise<void> {
    const running = this.inFlight.get(kind);
    if (!running) return this.run(kind);
    let following = this.following.get(kind);
    if (!following) {
      following = running.then(() => {
        this.following.delete(kind);
        return this.run(kind);
      });
      this.following.set(kind, following);
    }
    return following;
  }

  async runAll(
    kinds: PollingKind[] = ALL_KINDS,
    { fresh = false }: { fresh?: boolean } = {}
  ): Promise<void> {
    const run = (kind: PollingKind) =>
      fresh ? this.runFresh(kind) : this.run(kind);
    // Sprints first: the issue keys seen there tell the other collectors
    // which words in a commit message are issue keys.
    if (kinds.includes("sprints")) await run("sprints");
    await Promise.all(
      kinds.filter((kind) => kind !== "sprints").map((kind) => run(kind))
    );
  }

  /**
   * A write to Jira or GitLab went through: collects what it changed, in
   * the background, from readings that start after it.
   */
  collectAfterWrite(kinds: PollingKind[]) {
    const collected = this.runAll(kinds, { fresh: true }).finally(() =>
      this.owed.delete(collected)
    );
    this.owed.add(collected);
  }

  /** Resolves once everything writes asked to be collected again is stored. */
  async written(): Promise<void> {
    await Promise.all(this.owed);
  }

  /** Refreshes everything shortly, once, however often it is asked. */
  requestSoon() {
    if (!this.config.polling.enabled) return;
    if (this.soon) clearTimeout(this.soon);
    this.soon = setTimeout(() => {
      this.soon = null;
      void this.runAll();
    }, 1500);
  }

  private async execute(kind: PollingKind) {
    const startedAt = Date.now();
    try {
      const workspace = await loadWorkspace(this.prisma);
      const { data, problems, outage } =
        await this.collectors[kind].collect(workspace);
      const durationMs = Date.now() - startedAt;
      // With Jira or GitLab out (a dropped VPN, an expired token), what was
      // collected is emptier than reality. Earlier data, shown with its
      // age, is more use than a screen that suddenly goes blank.
      if (
        outage &&
        (await this.snapshots.keep(kind, { problems, durationMs }))
      ) {
        return;
      }
      await this.snapshots.write(kind, { data, problems, durationMs });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.warn(`Refreshing ${kind} failed: ${message}`);
      await this.snapshots
        .fail(kind, message, Date.now() - startedAt)
        .catch(() => undefined);
    }
  }

  async freshness(kinds: PollingKind[] = ALL_KINDS): Promise<Freshness[]> {
    const [meta, { polling }] = await Promise.all([
      this.snapshots.meta(),
      this.settings.get(),
    ]);
    return kinds.map((kind) => {
      const row = meta.get(kind);
      return {
        kind,
        fetchedAt: row?.fetchedAt?.toISOString() ?? null,
        running: this.inFlight.has(kind),
        intervalSeconds: polling[kind],
        durationMs: row?.durationMs ?? null,
        problems: row?.problems ?? [],
        lastError: row?.lastError ?? null,
      };
    });
  }

  async status(): Promise<RefreshStatus> {
    return { scheduler: this.scheduler, kinds: await this.freshness() };
  }
}
