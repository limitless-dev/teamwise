import { Injectable } from "@nestjs/common";

import type { PersonSystem } from "@teamwise/contracts";

import { GitlabClient } from "../../integrations/gitlab/gitlab.client";
import { IntegrationError } from "../../integrations/http/integration-error";
import type { IntegrationImage } from "../../integrations/http/integration-http";
import { JiraClient } from "../../integrations/jira/jira.client";
import { jiraAvatarUrl } from "../../integrations/jira/jira.schemas";

const MINUTE = 60_000;
/** How long an avatar is kept before Jira or GitLab is asked again. */
const FOUND_MS = 6 * 60 * MINUTE;
/** How long "this person has no avatar" is believed. */
const MISSING_MS = 10 * MINUTE;
/** How long a failed read is not tried again, so an outage is not hammered. */
const FAILED_MS = MINUTE;
/** How long an address learnt from a search stays good enough to skip asking. */
const ADDRESS_MS = 10 * MINUTE;
const MAX_ENTRIES = 500;

const keyOf = (system: PersonSystem, username: string) =>
  `${system}:${username.toLowerCase()}`;

/** Keeps a map from growing without end: the oldest entry makes room. */
function put<Value>(map: Map<string, Value>, key: string, value: Value) {
  map.delete(key);
  map.set(key, value);
  if (map.size > MAX_ENTRIES) map.delete(map.keys().next().value!);
}

/**
 * People's avatars, read from Jira and GitLab with the tokens and kept in
 * memory. The browser cannot fetch them itself: it has no token, and both
 * systems may want a sign-in. Nothing is stored, so a restart (which is what
 * a change of INTEGRATION_MODE takes) starts empty.
 */
@Injectable()
export class AvatarService {
  private readonly addresses = new Map<
    string,
    { until: number; url: string | null }
  >();
  private readonly avatars = new Map<
    string,
    { until: number; result: Promise<IntegrationImage | null> }
  >();

  constructor(
    private readonly jira: JiraClient,
    private readonly gitlab: GitlabClient
  ) {}

  /** Whether an avatar address from a Jira or GitLab answer is one teamwise reads. */
  readable(system: PersonSystem, url: string | null | undefined): boolean {
    return Boolean(url && this.client(system).avatarPath(url));
  }

  /**
   * Notes where someone's avatar is, from an answer that already said, so
   * showing it does not take a second question.
   */
  remember(system: PersonSystem, username: string, url: string | null) {
    put(this.addresses, keyOf(system, username), {
      until: Date.now() + ADDRESS_MS,
      url,
    });
  }

  /** The person's avatar, or null when that system has none teamwise can read. */
  get(
    system: PersonSystem,
    username: string
  ): Promise<IntegrationImage | null> {
    const key = keyOf(system, username);
    const kept = this.avatars.get(key);
    if (kept && kept.until > Date.now()) return kept.result;

    const entry = {
      until: Date.now() + FOUND_MS,
      result: this.read(system, username),
    };
    entry.result.then(
      (avatar) => {
        if (!avatar) entry.until = Date.now() + MISSING_MS;
      },
      () => {
        entry.until = Date.now() + FAILED_MS;
      }
    );
    put(this.avatars, key, entry);
    return entry.result;
  }

  private client(system: PersonSystem) {
    return system === "jira" ? this.jira : this.gitlab;
  }

  private async read(system: PersonSystem, username: string) {
    const known = this.addresses.get(keyOf(system, username));
    const url =
      known && known.until > Date.now()
        ? known.url
        : await this.findAddress(system, username);
    const path = url ? this.client(system).avatarPath(url) : null;
    if (!path) return null;
    try {
      return (await this.client(system).readAvatar(path)).data;
    } catch (error) {
      // An address that leads nowhere is the same to the reader as no avatar.
      if (error instanceof IntegrationError && error.kind === "not_found") {
        return null;
      }
      throw error;
    }
  }

  private async findAddress(system: PersonSystem, username: string) {
    if (system === "gitlab") {
      const { data } = await this.gitlab.findUser(username);
      return data[0]?.avatar_url ?? null;
    }
    try {
      return jiraAvatarUrl((await this.jira.getUser(username)).data);
    } catch (error) {
      // Jira answers "not found" for a username it does not have.
      if (error instanceof IntegrationError && error.kind === "not_found") {
        return null;
      }
      throw error;
    }
  }
}
