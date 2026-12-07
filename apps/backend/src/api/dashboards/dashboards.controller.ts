import { Body, Controller, Get, HttpCode, Post } from "@nestjs/common";
import { z } from "zod";

import {
  refreshRequestSchema,
  type AttentionView,
  type EnvironmentsView,
  type MergeRequestsView,
  type RefreshRequest,
  type RefreshStatus,
  type ReleasesView,
  type SprintsView,
  type TestsView,
  type TimelineView,
  type VulnerabilitiesView,
  type WorkloadView,
} from "@teamwise/contracts";

import { RefreshService } from "../../collect/refresh.service";
import { API_PREFIX } from "../../common/api";
import { ZodBody } from "../../common/zod-body.pipe";
import { DashboardsService } from "./dashboards.service";

const itemKeySchema = z.object({ key: z.string().min(1).max(300) });
type ItemKey = z.infer<typeof itemKeySchema>;

@Controller(API_PREFIX)
export class DashboardsController {
  constructor(
    private readonly dashboards: DashboardsService,
    private readonly refresh: RefreshService
  ) {}

  @Get("attention")
  attention(): Promise<AttentionView> {
    return this.dashboards.attention();
  }

  @Post("attention/dismissals")
  @HttpCode(204)
  async dismiss(@Body(new ZodBody(itemKeySchema)) body: ItemKey) {
    await this.dashboards.dismiss(body.key);
  }

  @Post("attention/dismissals/remove")
  @HttpCode(204)
  async restore(@Body(new ZodBody(itemKeySchema)) body: ItemKey) {
    await this.dashboards.restore(body.key);
  }

  @Get("environments")
  environments(): Promise<EnvironmentsView> {
    return this.dashboards.environments();
  }

  @Get("merge-requests")
  mergeRequests(): Promise<MergeRequestsView> {
    return this.dashboards.mergeRequests();
  }

  @Get("sprints")
  sprints(): Promise<SprintsView> {
    return this.dashboards.sprints();
  }

  @Get("workload")
  workload(): Promise<WorkloadView> {
    return this.dashboards.workload();
  }

  @Get("releases")
  releases(): Promise<ReleasesView> {
    return this.dashboards.releases();
  }

  @Get("timeline")
  timeline(): Promise<TimelineView> {
    return this.dashboards.timeline();
  }

  @Get("tests")
  tests(): Promise<TestsView> {
    return this.dashboards.tests();
  }

  @Get("vulnerabilities")
  vulnerabilities(): Promise<VulnerabilitiesView> {
    return this.dashboards.vulnerabilities();
  }

  @Get("refresh")
  status(): Promise<RefreshStatus> {
    return this.refresh.status();
  }

  /**
   * Answers once what the last writes changed has been collected again, so
   * the screen that sent one knows when to read its view. A write answers as
   * soon as Jira or GitLab took it; this is the wait that follows.
   */
  @Get("refresh/written")
  async written(): Promise<RefreshStatus> {
    await this.refresh.written();
    return this.refresh.status();
  }

  /** Collects now and answers when done, so the screen can show the result. */
  @Post("refresh")
  async refreshNow(
    @Body(new ZodBody(refreshRequestSchema)) body: RefreshRequest
  ): Promise<RefreshStatus> {
    await this.refresh.runAll(body.kinds);
    return this.refresh.status();
  }
}
