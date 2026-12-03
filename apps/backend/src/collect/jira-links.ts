import { Inject, Injectable } from "@nestjs/common";

import type { AppConfig } from "../config/config";
import { APP_CONFIG } from "../config/config.module";

/** Builds links a person can open in Jira's web interface. */
@Injectable()
export class JiraLinks {
  private readonly webBase: string;

  constructor(@Inject(APP_CONFIG) config: AppConfig) {
    const { mode, jira } = config.integrations;
    // The simulator has no web interface; a clearly fake address beats a
    // link into teamwise's own API.
    this.webBase =
      mode === "simulated" || !jira.baseUrl
        ? "https://jira.example.invalid"
        : jira.baseUrl;
  }

  issue(key: string): string {
    return `${this.webBase}/browse/${encodeURIComponent(key)}`;
  }
}
