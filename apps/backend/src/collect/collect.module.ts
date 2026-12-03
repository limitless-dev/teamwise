import { Global, Module } from "@nestjs/common";

import { AppInfoModule } from "../api/app-info/app-info.module";
import { SettingsModule } from "../api/settings/settings.module";
import { AttentionCollector } from "./attention.collector";
import { CoverageCollector } from "./coverage.collector";
import { GapsCollector } from "./gaps.collector";
import { IssueLookupService } from "./issue-lookup.service";
import { JiraLinks } from "./jira-links";
import { KnownIssueKeys } from "./known-issue-keys";
import { MergeRequestsCollector } from "./merge-requests.collector";
import { PipelinesCollector } from "./pipelines.collector";
import { RefreshService } from "./refresh.service";
import { ReleasesCollector } from "./releases.collector";
import { SnapshotStore } from "./snapshot.store";
import { SprintsCollector } from "./sprints.collector";
import { VulnerabilitiesCollector } from "./vulnerabilities.collector";

/**
 * Reads Jira and GitLab in the background and keeps the results, so every
 * screen opens at once from stored data instead of waiting on other systems.
 */
@Global()
@Module({
  imports: [AppInfoModule, SettingsModule],
  providers: [
    SnapshotStore,
    JiraLinks,
    IssueLookupService,
    KnownIssueKeys,
    AttentionCollector,
    PipelinesCollector,
    MergeRequestsCollector,
    SprintsCollector,
    GapsCollector,
    ReleasesCollector,
    CoverageCollector,
    VulnerabilitiesCollector,
    RefreshService,
  ],
  exports: [SnapshotStore, JiraLinks, IssueLookupService, RefreshService],
})
export class CollectModule {}
