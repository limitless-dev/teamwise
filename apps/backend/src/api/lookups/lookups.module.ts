import { Module } from "@nestjs/common";

import { AvatarsModule } from "../avatars/avatars.module";
import { LookupsController } from "./lookups.controller";
import { PeopleLookupService } from "./people-lookup.service";

@Module({
  imports: [AvatarsModule],
  controllers: [LookupsController],
  providers: [PeopleLookupService],
})
export class LookupsModule {}
