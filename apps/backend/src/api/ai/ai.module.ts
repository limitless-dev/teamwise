import { Module } from "@nestjs/common";

import { DashboardsModule } from "../dashboards/dashboards.module";
import { SettingsModule } from "../settings/settings.module";
import { AiController } from "./ai.controller";
import { AiService } from "./ai.service";

@Module({
  imports: [SettingsModule, DashboardsModule],
  controllers: [AiController],
  providers: [AiService],
})
export class AiModule {}
