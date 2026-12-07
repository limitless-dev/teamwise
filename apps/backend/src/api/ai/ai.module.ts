import { Module } from "@nestjs/common";

import { AppInfoModule } from "../app-info/app-info.module";
import { DashboardsModule } from "../dashboards/dashboards.module";
import { InsightsModule } from "../insights/insights.module";
import { SettingsModule } from "../settings/settings.module";
import { AiController } from "./ai.controller";
import { AiService } from "./ai.service";
import { Writings } from "./writings";

@Module({
  imports: [SettingsModule, DashboardsModule, AppInfoModule, InsightsModule],
  controllers: [AiController],
  providers: [AiService, Writings],
})
export class AiModule {}
