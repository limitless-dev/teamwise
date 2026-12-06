import { Module } from "@nestjs/common";

import { SettingsModule } from "../settings/settings.module";
import { CategoriesService } from "./categories.service";
import { ProjectsController } from "./projects.controller";
import { ProjectsService } from "./projects.service";

@Module({
  imports: [SettingsModule],
  controllers: [ProjectsController],
  providers: [ProjectsService, CategoriesService],
  exports: [ProjectsService],
})
export class ProjectsModule {}
