import { Module } from "@nestjs/common";

import { SettingsModule } from "../settings/settings.module";
import { ConnectionCheckController } from "./connection-check.controller";
import { ConnectionCheckService } from "./connection-check.service";

@Module({
  imports: [SettingsModule],
  controllers: [ConnectionCheckController],
  providers: [ConnectionCheckService],
})
export class ConnectionCheckModule {}
