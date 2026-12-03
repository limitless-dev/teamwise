import { Injectable } from "@nestjs/common";

import type { Identity, SystemIdentity } from "@teamwise/contracts";

import { GitlabClient } from "../../integrations/gitlab/gitlab.client";
import { IntegrationError } from "../../integrations/http/integration-error";
import { JiraClient } from "../../integrations/jira/jira.client";

const CACHE_MS = 5 * 60_000;

const unavailable = (error: unknown): SystemIdentity => ({
  status: "unavailable",
  reason:
    error instanceof IntegrationError
      ? error.message
      : "Teamwise could not work out who the token belongs to.",
});

/**
 * "Me" is whoever owns the tokens in .env. It is asked of Jira and GitLab
 * and never stored, so a teammate running their own copy sees their own work.
 */
@Injectable()
export class IdentityService {
  private cached: { at: number; identity: Identity } | null = null;

  constructor(
    private readonly jira: JiraClient,
    private readonly gitlab: GitlabClient
  ) {}

  async get(options: { fresh?: boolean } = {}): Promise<Identity> {
    if (
      !options.fresh &&
      this.cached &&
      Date.now() - this.cached.at < CACHE_MS
    ) {
      return this.cached.identity;
    }

    const [jira, gitlab] = await Promise.all([
      this.jira.myself().then(
        ({ data }): SystemIdentity => ({
          status: "ok",
          username: data.name,
          displayName: data.displayName,
          externalId: data.key ?? data.name,
          avatarUrl: data.avatarUrls?.["48x48"] ?? null,
        }),
        unavailable
      ),
      this.gitlab.currentUser().then(
        ({ data }): SystemIdentity => ({
          status: "ok",
          username: data.username,
          displayName: data.name,
          externalId: String(data.id),
          avatarUrl: data.avatar_url ?? null,
        }),
        unavailable
      ),
    ]);

    const identity: Identity = { jira, gitlab };
    // A failure is not remembered: the next request tries again.
    this.cached =
      jira.status === "ok" && gitlab.status === "ok"
        ? { at: Date.now(), identity }
        : null;
    return identity;
  }
}
