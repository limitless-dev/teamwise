import { Injectable } from "@nestjs/common";

import {
  PEOPLE_SEARCH_MIN_LENGTH,
  type PeopleLookup,
  type PersonSystem,
} from "@teamwise/contracts";

import { GitlabClient } from "../../integrations/gitlab/gitlab.client";
import { IntegrationError } from "../../integrations/http/integration-error";
import { JiraClient } from "../../integrations/jira/jira.client";
import { jiraAvatarUrl } from "../../integrations/jira/jira.schemas";
import { AvatarService } from "../avatars/avatar.service";
import { matchPeople, type GitlabPerson, type JiraPerson } from "./people";

/** How many accounts each system is asked for, and how many people come back. */
const LIMIT = 20;
/** How many people found in one system only are then looked for in the other. */
const FOLLOW_UPS = 3;

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/** The accounts with distinct usernames, the first of each kept. */
function distinct<Account extends { username: string }>(accounts: Account[]) {
  return accounts.filter(
    (account, index) =>
      accounts.findIndex((other) => same(other.username, account.username)) ===
      index
  );
}

/** The different texts worth searching for, long enough to search with. */
const texts = (...candidates: Array<string | undefined>) => [
  ...new Set(
    candidates
      .map((text) => text?.trim() ?? "")
      .filter((text) => text.length >= PEOPLE_SEARCH_MIN_LENGTH)
  ),
];

/** A follow-up that fails only means that person stays as they were found. */
const orNothing = (error: unknown) => {
  if (!(error instanceof IntegrationError)) throw error;
  return [];
};

/**
 * Searches Jira and GitLab for people at once. One system failing does not
 * hide what the other found: its explanation comes back beside the people.
 */
@Injectable()
export class PeopleLookupService {
  constructor(
    private readonly jira: JiraClient,
    private readonly gitlab: GitlabClient,
    private readonly avatars: AvatarService
  ) {}

  async search(search: string): Promise<PeopleLookup> {
    const term = search.trim();
    if (term.length < PEOPLE_SEARCH_MIN_LENGTH) {
      return { people: [], problems: [] };
    }

    const problems: PeopleLookup["problems"] = [];
    const orProblem = (system: PersonSystem) => (error: unknown) => {
      if (!(error instanceof IntegrationError)) throw error;
      problems.push({ system, message: error.message });
      return null;
    };
    const [jira, gitlab] = await Promise.all([
      this.inJira(term, LIMIT).catch(orProblem("jira")),
      this.inGitlab(term, LIMIT).catch(orProblem("gitlab")),
    ]);

    // The two systems match text differently, so someone found in one may
    // have been missed in the other though they are there. Those few are
    // looked for again by what the system that found them says of them.
    const first = matchPeople(jira ?? [], gitlab ?? []);
    const jiraOnly = (jira ?? [])
      .filter((account) =>
        first.some(
          (person) =>
            person.jira?.username === account.username && !person.gitlab
        )
      )
      .slice(0, FOLLOW_UPS);
    const gitlabOnly = (gitlab ?? [])
      .filter((account) =>
        first.some(
          (person) =>
            person.gitlab?.username === account.username && !person.jira
        )
      )
      .slice(0, FOLLOW_UPS);

    const [moreGitlab, moreJira] = await Promise.all([
      gitlab === null
        ? []
        : Promise.all(
            jiraOnly.flatMap((account) =>
              // GitLab does not search e-mail addresses, but a company
              // address often starts with the GitLab username.
              texts(account.displayName, account.email?.split("@")[0]).map(
                (text) => this.inGitlab(text, 5).catch(orNothing)
              )
            )
          ),
      jira === null
        ? []
        : Promise.all(
            gitlabOnly.flatMap((account) =>
              // Jira does search e-mail addresses, which the GitLab username
              // often begins.
              texts(account.displayName, account.username).map((text) =>
                this.inJira(text, 5).catch(orNothing)
              )
            )
          ),
    ]);

    const asked = {
      jira: new Set((jira ?? []).map((account) => account.username)),
      gitlab: new Set((gitlab ?? []).map((account) => account.username)),
    };
    const people = matchPeople(
      distinct([...(jira ?? []), ...moreJira.flat()]),
      distinct([...(gitlab ?? []), ...moreGitlab.flat()])
    )
      // A follow-up may bring in others of the same name: only people the
      // search itself found are offered.
      .filter(
        (person) =>
          (person.jira && asked.jira.has(person.jira.username)) ||
          (person.gitlab && asked.gitlab.has(person.gitlab.username))
      )
      .slice(0, LIMIT);

    return { people, problems };
  }

  private async inJira(query: string, limit: number): Promise<JiraPerson[]> {
    const { data } = await this.jira.searchUsers({ query, maxResults: limit });
    return data
      .filter((user) => user.active !== false)
      .map((user) => {
        const avatar = jiraAvatarUrl(user);
        this.avatars.remember("jira", user.name, avatar);
        return {
          username: user.name,
          displayName: user.displayName,
          email: user.emailAddress ?? null,
          hasAvatar: this.avatars.readable("jira", avatar),
        };
      });
  }

  private async inGitlab(
    search: string,
    limit: number
  ): Promise<GitlabPerson[]> {
    const { data } = await this.gitlab.searchUsers({ search, perPage: limit });
    return data
      .filter((user) => (user.state ?? "active") === "active")
      .map((user) => {
        const avatar = user.avatar_url ?? null;
        this.avatars.remember("gitlab", user.username, avatar);
        return {
          username: user.username,
          displayName: user.name,
          hasAvatar: this.avatars.readable("gitlab", avatar),
        };
      });
  }
}
