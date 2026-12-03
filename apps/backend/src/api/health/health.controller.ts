import { Controller, Get, Inject } from "@nestjs/common";

import type { Health } from "@teamwise/contracts";

import { API_PREFIX } from "../../common/api";
import type { AppConfig } from "../../config/config";
import { APP_CONFIG } from "../../config/config.module";
import { PrismaService } from "../../shared/prisma/prisma.service";
import { pingRedis } from "../../shared/redis.probe";

@Controller(`${API_PREFIX}/health`)
export class HealthController {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(APP_CONFIG) private readonly config: AppConfig
  ) {}

  @Get()
  async health(): Promise<Health> {
    const [database, redis] = await Promise.all([
      this.prisma.$queryRaw`SELECT 1`.then(
        () => "up" as const,
        () => "down" as const
      ),
      pingRedis(this.config.redis).then(
        () => "up" as const,
        () => "down" as const
      ),
    ]);
    return {
      status: database === "up" && redis === "up" ? "ok" : "degraded",
      database,
      redis,
    };
  }
}
