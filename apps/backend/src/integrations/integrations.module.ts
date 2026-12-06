import { Global, Module } from "@nestjs/common";

import type { AppConfig } from "../config/config";
import { APP_CONFIG } from "../config/config.module";
import { RepositoryClones } from "./git/repository-clones";
import { GitlabClient } from "./gitlab/gitlab.client";
import { JiraClient } from "./jira/jira.client";
import { LlmClient } from "./llm/llm.client";

/**
 * The three clients for the outside world, and the clones of the
 * Repositories, which reach GitLab through git rather than its API. In simulated mode the
 * configuration already points them at the built-in simulator, so the same
 * client code runs either way.
 */
@Global()
@Module({
  providers: [
    {
      provide: JiraClient,
      inject: [APP_CONFIG],
      useFactory: ({ integrations }: AppConfig) =>
        new JiraClient({
          ...integrations.jira,
          timeoutMs: integrations.timeoutMs,
        }),
    },
    {
      provide: GitlabClient,
      inject: [APP_CONFIG],
      useFactory: ({ integrations }: AppConfig) =>
        new GitlabClient({
          ...integrations.gitlab,
          timeoutMs: integrations.timeoutMs,
        }),
    },
    {
      provide: RepositoryClones,
      inject: [APP_CONFIG],
      useFactory: ({ integrations, data }: AppConfig) =>
        new RepositoryClones({
          baseUrl: integrations.gitlab.baseUrl,
          token: integrations.gitlab.token,
          dataDir: data.dir,
          mode: integrations.mode,
        }),
    },
    {
      provide: LlmClient,
      inject: [APP_CONFIG],
      useFactory: ({ integrations }: AppConfig) =>
        new LlmClient({
          baseUrl: integrations.llm.baseUrl,
          token: integrations.llm.token,
          timeoutMs: integrations.timeoutMs,
        }),
    },
  ],
  exports: [JiraClient, GitlabClient, LlmClient, RepositoryClones],
})
export class IntegrationsModule {}
