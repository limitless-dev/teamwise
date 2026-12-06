import { Injectable } from "@nestjs/common";

import type {
  JiraVersionInfo,
  Release,
  RepositoryReleases,
} from "@teamwise/contracts";

import { GitlabClient } from "../integrations/gitlab/gitlab.client";
import { JiraClient } from "../integrations/jira/jira.client";
import { PARALLEL, type Collected, type Collector } from "./collector";
import { toGapSide } from "./gaps.collector";
import { mapLimit, ProblemLog, toIso } from "./helpers";
import { IssueLookupService } from "./issue-lookup.service";
import { KnownIssueKeys } from "./known-issue-keys";
import type { ReleasesSnapshot } from "./snapshots";
import {
  gitlabRef,
  naming,
  repositoriesRead,
  type Workspace,
} from "./workspace";

/**
 * How many of the newest Releases are read: one page, the most GitLab hands
 * over at once. A Repository with exactly this many may have older ones.
 */
const RELEASES_READ = 100;

/** How many of the newest Releases have their contents worked out. */
const DETAILED_RELEASES = 5;

/**
 * Releases (the tags of each Repository), what each one contained, what sits
 * on the production branch unreleased, and Jira's fix versions.
 */
@Injectable()
export class ReleasesCollector implements Collector<ReleasesSnapshot> {
  constructor(
    private readonly gitlab: GitlabClient,
    private readonly jira: JiraClient,
    private readonly issues: IssueLookupService,
    private readonly knownKeys: KnownIssueKeys
  ) {}

  async collect(workspace: Workspace): Promise<Collected<ReleasesSnapshot>> {
    const log = new ProblemLog();
    const findKeys = await this.knownKeys.finder(workspace);
    const repositories: ReleasesSnapshot["repositories"] = {};
    const versions: ReleasesSnapshot["versions"] = {};

    await mapLimit(
      repositoriesRead(workspace, "releases"),
      PARALLEL,
      async ({ repository }) => {
        const ref = gitlabRef(repository);
        const productionBranch =
          repository.environments.find((env) => env.isProduction)?.branch ??
          null;
        const entry: RepositoryReleases = {
          repositoryId: repository.id,
          ...naming(repository),
          gitlabPath: repository.gitlabPath,
          productionBranch,
          releases: [],
          olderNotRead: false,
          unreleased: null,
          problem: null,
        };
        repositories[repository.id] = entry;

        const tags = await log.attempt(
          "gitlab",
          `Tags of ${repository.gitlabPath}`,
          () => this.gitlab.listTags(ref, { perPage: RELEASES_READ })
        );
        if (!tags.ok) {
          entry.problem = tags.message;
          return;
        }

        const releases: Release[] = tags.value.data
          .map((tag) => ({
            tag: tag.name,
            at: toIso(tag.commit?.committed_date ?? tag.commit?.created_at),
            sha: tag.commit?.id ?? tag.target ?? null,
            url: repository.webUrl
              ? `${repository.webUrl}/-/tags/${encodeURIComponent(tag.name)}`
              : null,
            commitCount: null,
            issueKeys: [],
          }))
          .sort((a, b) => (b.at ?? "").localeCompare(a.at ?? ""));
        entry.releases = releases;
        entry.olderNotRead = releases.length >= RELEASES_READ;

        // What each recent Release contained: everything since the one before.
        for (
          let index = 0;
          index < Math.min(DETAILED_RELEASES, releases.length - 1);
          index++
        ) {
          const release = releases[index]!;
          const previous = releases[index + 1]!;
          const between = await log.attempt(
            "gitlab",
            `Contents of ${release.tag} in ${repository.gitlabPath}`,
            () => this.gitlab.compare(ref, previous.tag, release.tag)
          );
          if (between.ok) {
            const side = toGapSide(between.value.data.commits, findKeys);
            release.commitCount = side.count;
            release.issueKeys = side.issueKeys;
          }
        }

        const newest = releases[0];
        const branch = productionBranch ?? repository.defaultBranch;
        if (newest && branch) {
          const since = await log.attempt(
            "gitlab",
            `Unreleased commits of ${repository.gitlabPath}`,
            () => this.gitlab.compare(ref, newest.tag, branch)
          );
          if (since.ok) {
            const side = toGapSide(since.value.data.commits, findKeys);
            entry.unreleased = {
              count: side.count,
              issueKeys: side.issueKeys,
              oldestAt: side.oldestAt,
            };
          }
        }
      }
    );

    for (const project of workspace.projects) {
      const found: JiraVersionInfo[] = [];
      for (const source of project.jiraSources) {
        if (source.kind !== "PROJECT") continue;
        const list = await log.attempt(
          "jira",
          `Versions of Jira project ${source.externalId}`,
          () => this.jira.listVersions(source.externalId)
        );
        if (!list.ok) continue;
        for (const version of list.value.data) {
          if (version.archived) continue;
          found.push({
            projectKey: source.externalId,
            name: version.name,
            released: version.released ?? false,
            releaseDate: version.releaseDate?.slice(0, 10) ?? null,
          });
        }
      }
      versions[project.id] = found;
    }

    const keys = Object.values(repositories).flatMap((repository) => [
      ...repository.releases.flatMap((release) => release.issueKeys),
      ...(repository.unreleased?.issueKeys ?? []),
    ]);
    return {
      data: { repositories, versions, issues: await this.issues.lookup(keys) },
      problems: log.problems,
      outage: log.outage,
    };
  }
}
