import { Controller, Get, HttpCode, Post } from "@nestjs/common";

import type { ConnectionCheckReport } from "@teamwise/contracts";

import { API_PREFIX } from "../../common/api";
import { ConnectionCheckService } from "./connection-check.service";

@Controller(`${API_PREFIX}/connection-check`)
export class ConnectionCheckController {
  constructor(private readonly service: ConnectionCheckService) {}

  /** The most recent report, or null when the check has never run. */
  @Get("latest")
  async latest(): Promise<{ report: ConnectionCheckReport | null }> {
    return { report: await this.service.latest() };
  }

  @Post("run")
  @HttpCode(200)
  run(): Promise<ConnectionCheckReport> {
    return this.service.run();
  }
}
