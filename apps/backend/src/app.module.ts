import { DynamicModule, Module } from "@nestjs/common";

import { ActionsModule } from "./api/actions/actions.module";
import { AiModule } from "./api/ai/ai.module";
import { AppInfoModule } from "./api/app-info/app-info.module";
import { AvatarsModule } from "./api/avatars/avatars.module";
import { CommentsModule } from "./api/comments/comments.module";
import { ConnectionCheckModule } from "./api/connection-check/connection-check.module";
import { DashboardsModule } from "./api/dashboards/dashboards.module";
import { HealthController } from "./api/health/health.controller";
import { InsightsModule } from "./api/insights/insights.module";
import { LookupsModule } from "./api/lookups/lookups.module";
import { MembersModule } from "./api/members/members.module";
import { ProjectsModule } from "./api/projects/projects.module";
import { SettingsModule } from "./api/settings/settings.module";
import { CollectModule } from "./collect/collect.module";
import type { AppConfig } from "./config/config";
import { ConfigModule } from "./config/config.module";
import { IntegrationsModule } from "./integrations/integrations.module";
import { PrismaModule } from "./shared/prisma/prisma.module";
import { SimulatorModule } from "./simulator/simulator.module";

@Module({})
export class AppModule {
  /**
   * The configuration is passed in rather than read from the environment
   * here, so tests can build the app with any configuration they need.
   */
  static register(config: AppConfig): DynamicModule {
    return {
      module: AppModule,
      imports: [
        ConfigModule.register(config),
        PrismaModule,
        IntegrationsModule,
        // The fake Jira, GitLab and LLM gateway exist only in simulated mode.
        ...(config.integrations.mode === "simulated" ? [SimulatorModule] : []),
        AppInfoModule,
        ConnectionCheckModule,
        SettingsModule,
        MembersModule,
        ProjectsModule,
        LookupsModule,
        AvatarsModule,
        CollectModule,
        DashboardsModule,
        InsightsModule,
        ActionsModule,
        CommentsModule,
        AiModule,
      ],
      controllers: [HealthController],
    };
  }
}
