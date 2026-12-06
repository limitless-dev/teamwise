import { Module } from "@nestjs/common";

import { SimGitController } from "./sim-git.controller";
import {
  SimGitlabController,
  SimGitlabUploadsController,
} from "./sim-gitlab.controller";
import {
  SimJiraAvatarController,
  SimJiraController,
} from "./sim-jira.controller";
import { SimLlmController } from "./sim-llm.controller";

/**
 * Fake Jira, GitLab and LLM gateway, served under /sim by this same process.
 * GitLab's Repositories can be cloned as well as read through its API.
 * Loaded only when INTEGRATION_MODE=simulated.
 */
@Module({
  controllers: [
    SimJiraController,
    SimJiraAvatarController,
    SimGitlabController,
    SimGitlabUploadsController,
    SimGitController,
    SimLlmController,
  ],
})
export class SimulatorModule {}
