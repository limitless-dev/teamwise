import { Global, Module } from "@nestjs/common";

import { AppInfoModule } from "../api/app-info/app-info.module";
import { SettingsModule } from "../api/settings/settings.module";
import { AttentionCollector } from "./attention.collector";
import { CodeCollector } from "./code.collector";
import { GapsCollector } from "./gaps.collector";
import { IssueLookupService } from "./issue-lookup.service";
import { JiraFields } from "./jira-fields";
import { JiraLinks } from "./jira-links";
import { KnownIssueKeys } from "./known-issue-keys";
import { MergeRequestsCollector } from "./merge-requests.collector";
import { PipelinesCollector } from "./pipelines.collector";
import { RefreshService } from "./refresh.service";
import { ReleasesCollector } from "./releases.collector";
import { SnapshotStore } from "./snapshot.store";
import { SprintsCollector } from "./sprints.collector";
import { TestsCollector } from "./tests.collector";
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
    JiraFields,
    IssueLookupService,
    KnownIssueKeys,
    AttentionCollector,
    PipelinesCollector,
    MergeRequestsCollector,
    SprintsCollector,
    GapsCollector,
    ReleasesCollector,
    TestsCollector,
    VulnerabilitiesCollector,
    CodeCollector,
    RefreshService,
  ],
  exports: [
    SnapshotStore,
    JiraLinks,
    JiraFields,
    IssueLookupService,
    KnownIssueKeys,
    RefreshService,
  ],
})
export class CollectModule {}
