import { Module } from "@nestjs/common";

import { SimGitlabController } from "./sim-gitlab.controller";
import { SimJiraController } from "./sim-jira.controller";
import { SimLlmController } from "./sim-llm.controller";

/**
 * Fake Jira, GitLab and LLM gateway, served under /sim by this same process.
 * Loaded only when INTEGRATION_MODE=simulated.
 */
@Module({
  controllers: [SimJiraController, SimGitlabController, SimLlmController],
})
export class SimulatorModule {}
