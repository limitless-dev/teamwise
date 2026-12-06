import { Module } from "@nestjs/common";

import { AppInfoModule } from "../app-info/app-info.module";
import { ActionsController } from "./actions.controller";
import { ActionsService } from "./actions.service";

@Module({
  imports: [AppInfoModule],
  controllers: [ActionsController],
  providers: [ActionsService],
  exports: [ActionsService],
})
export class ActionsModule {}
