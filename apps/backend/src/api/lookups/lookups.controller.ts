import { Controller, Get, Param, Query } from "@nestjs/common";

import type {
  GitlabBranchLookup,
  GitlabProjectLookup,
  JiraBoardLookup,
  JiraProjectLookup,
  LlmModelLookup,
  PeopleLookup,
} from "@teamwise/contracts";

import { API_PREFIX } from "../../common/api";
import { GitlabClient } from "../../integrations/gitlab/gitlab.client";
import { JiraClient } from "../../integrations/jira/jira.client";
import { LlmClient } from "../../integrations/llm/llm.client";
import { PeopleLookupService } from "./people-lookup.service";

/**
 * Lists from Jira, GitLab and the LLM gateway that the Settings screens offer
 * as choices, so identifiers are picked rather than typed. A failed call
 * surfaces as a 502 carrying the integration's own explanation.
 */
@Controller(`${API_PREFIX}/lookups`)
export class LookupsController {
  constructor(
    private readonly jira: JiraClient,
    private readonly gitlab: GitlabClient,
    private readonly llm: LlmClient,
    private readonly peopleLookup: PeopleLookupService
  ) {}

  /**
   * People in Jira and GitLab matching a name or username, for adding a
   * Member. Unlike the other lookups this answers even when a system fails,
   * since the other one may still have found the person.
   */
  @Get("people")
  people(@Query("search") search?: string): Promise<PeopleLookup> {
    return this.peopleLookup.search(search ?? "");
  }

  @Get("gitlab/projects")
  async gitlabProjects(
    @Query("search") search?: string
  ): Promise<GitlabProjectLookup[]> {
    const { data } = await this.gitlab.searchProjects({ search, perPage: 30 });
    return data.map((project) => ({
      id: project.id,
      pathWithNamespace: project.path_with_namespace,
      name: project.name,
      webUrl: project.web_url,
      defaultBranch: project.default_branch ?? null,
    }));
  }

  /** `project` is a numeric ID or a full path. */
  @Get("gitlab/branches")
  async gitlabBranches(
    @Query("project") project: string,
    @Query("search") search?: string
  ): Promise<GitlabBranchLookup[]> {
    const { data } = await this.gitlab.listBranches(project, {
      search,
      perPage: 100,
    });
    return data.map((branch) => ({
      name: branch.name,
      isDefault: branch.default === true,
    }));
  }

  @Get("jira/projects")
  async jiraProjects(): Promise<JiraProjectLookup[]> {
    const { data } = await this.jira.listProjects();
    return data
      .map((project) => ({ key: project.key, name: project.name }))
      .sort((a, b) => a.key.localeCompare(b.key));
  }

  @Get("jira/projects/:key/boards")
  async jiraBoards(@Param("key") key: string): Promise<JiraBoardLookup[]> {
    const { data } = await this.jira.listBoards({
      projectKeyOrId: key,
      maxResults: 50,
    });
    return data.values.map((board) => ({
      id: board.id,
      name: board.name,
      type: board.type,
    }));
  }

  @Get("jira/boards")
  async allJiraBoards(): Promise<JiraBoardLookup[]> {
    const { data } = await this.jira.listBoards({ maxResults: 50 });
    return data.values.map((board) => ({
      id: board.id,
      name: board.name,
      type: board.type,
    }));
  }

  @Get("llm/models")
  async llmModels(): Promise<LlmModelLookup[]> {
    const { data } = await this.llm.listModels();
    return data.data.map((model) => ({
      id: model.id,
      ownedBy: model.owned_by ?? null,
    }));
  }
}
