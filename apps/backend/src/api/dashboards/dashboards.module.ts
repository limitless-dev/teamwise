import { Module } from "@nestjs/common";
import { APP_INTERCEPTOR } from "@nestjs/core";

import { SettingsModule } from "../settings/settings.module";
import { DashboardsController } from "./dashboards.controller";
import { DashboardsService } from "./dashboards.service";
import { RefreshOnChangeInterceptor } from "./refresh-on-change.interceptor";

@Module({
  imports: [SettingsModule],
  controllers: [DashboardsController],
  providers: [
    DashboardsService,
    { provide: APP_INTERCEPTOR, useClass: RefreshOnChangeInterceptor },
  ],
  exports: [DashboardsService],
})
export class DashboardsModule {}
