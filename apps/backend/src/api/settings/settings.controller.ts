import { Body, Controller, Delete, Get, Put } from "@nestjs/common";

import { settingsSchema, type Settings } from "@teamwise/contracts";

import { API_PREFIX } from "../../common/api";
import { ZodBody } from "../../common/zod-body.pipe";
import { SettingsService } from "./settings.service";

@Controller(`${API_PREFIX}/settings`)
export class SettingsController {
  constructor(private readonly service: SettingsService) {}

  @Get()
  get(): Promise<Settings> {
    return this.service.get();
  }

  @Put()
  replace(
    @Body(new ZodBody(settingsSchema)) body: Settings
  ): Promise<Settings> {
    return this.service.replace(body);
  }

  @Delete()
  reset(): Promise<Settings> {
    return this.service.reset();
  }
}
