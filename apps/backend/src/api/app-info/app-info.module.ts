import { Module } from "@nestjs/common";

import { AppInfoController } from "./app-info.controller";
import { IdentityService } from "./identity.service";

@Module({
  controllers: [AppInfoController],
  providers: [IdentityService],
  exports: [IdentityService],
})
export class AppInfoModule {}
