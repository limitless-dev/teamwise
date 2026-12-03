import { Injectable } from "@nestjs/common";

import {
  DEFAULT_SETTINGS,
  settingsSchema,
  type Settings,
} from "@teamwise/contracts";

import { PrismaService } from "../../shared/prisma/prisma.service";

const KEY = "settings";

/** Stored values laid over the defaults, so a setting added later still has a value. */
function withDefaults(stored: unknown): Settings {
  const value = (
    typeof stored === "object" && stored !== null ? stored : {}
  ) as Partial<Settings>;
  const merged = {
    ...DEFAULT_SETTINGS,
    ...value,
    polling: { ...DEFAULT_SETTINGS.polling, ...value.polling },
    thresholds: { ...DEFAULT_SETTINGS.thresholds, ...value.thresholds },
  };
  const parsed = settingsSchema.safeParse(merged);
  return parsed.success ? parsed.data : DEFAULT_SETTINGS;
}

@Injectable()
export class SettingsService {
  constructor(private readonly prisma: PrismaService) {}

  async get(): Promise<Settings> {
    const row = await this.prisma.appSetting.findUnique({
      where: { key: KEY },
    });
    return withDefaults(row?.value);
  }

  async replace(settings: Settings): Promise<Settings> {
    await this.prisma.appSetting.upsert({
      where: { key: KEY },
      create: { key: KEY, value: settings },
      update: { value: settings },
    });
    return settings;
  }

  /** Back to what a fresh install uses. */
  async reset(): Promise<Settings> {
    await this.prisma.appSetting.deleteMany({ where: { key: KEY } });
    return DEFAULT_SETTINGS;
  }
}
