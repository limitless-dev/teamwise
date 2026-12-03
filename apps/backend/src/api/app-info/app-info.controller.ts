import { Controller, Get, Inject } from "@nestjs/common";

import type { AppInfo, Identity } from "@teamwise/contracts";

import { API_PREFIX } from "../../common/api";
import type { AppConfig, SystemConfig } from "../../config/config";
import { APP_CONFIG } from "../../config/config.module";
import { IdentityService } from "./identity.service";

const describe = (system: SystemConfig) => ({
  configured: Boolean(system.baseUrl && system.token),
  baseUrl: system.baseUrl,
});

@Controller(API_PREFIX)
export class AppInfoController {
  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly identity: IdentityService
  ) {}

  /** What this copy of teamwise is connected to. Never includes a token. */
  @Get("app-info")
  appInfo(): AppInfo {
    const { app, integrations } = this.config;
    return {
      name: app.name,
      mode: integrations.mode,
      jira: describe(integrations.jira),
      gitlab: describe(integrations.gitlab),
      llm: {
        ...describe(integrations.llm),
        defaultModel: integrations.llm.defaultModel,
      },
    };
  }

  @Get("identity")
  me(): Promise<Identity> {
    return this.identity.get();
  }
}
