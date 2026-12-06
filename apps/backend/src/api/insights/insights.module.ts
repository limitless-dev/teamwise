import { Module } from "@nestjs/common";

import { ActionsModule } from "../actions/actions.module";
import { SettingsModule } from "../settings/settings.module";
import { FindingIssuesService } from "./finding-issues.service";
import { InsightsController } from "./insights.controller";
import { InsightsService } from "./insights.service";

/** What teamwise worked out from history, as opposed to what it read as it stands. */
@Module({
  imports: [SettingsModule, ActionsModule],
  controllers: [InsightsController],
  providers: [InsightsService, FindingIssuesService],
  exports: [InsightsService, FindingIssuesService],
})
export class InsightsModule {}
