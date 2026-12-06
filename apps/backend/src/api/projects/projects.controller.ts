import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
} from "@nestjs/common";

import {
  categoryInputSchema,
  categoryOrderSchema,
  jiraSourceInputSchema,
  projectInputSchema,
  repositoryFlowInputSchema,
  repositoryInputSchema,
  repositoryOrderSchema,
  repositoryUpdateSchema,
  teamInputSchema,
  type Category,
  type CategoryApplied,
  type CategoryData,
  type CategoryOrder,
  type JiraSource,
  type JiraSourceData,
  type ProjectData,
  type ProjectDetail,
  type ProjectSummary,
  type Repository,
  type RepositoryData,
  type RepositoryDirectory,
  type RepositoryFlowData,
  type RepositoryOrder,
  type RepositoryUpdate,
  type Team,
  type TeamData,
} from "@teamwise/contracts";

import { API_PREFIX } from "../../common/api";
import { ZodBody } from "../../common/zod-body.pipe";
import { CategoriesService } from "./categories.service";
import { ProjectsService } from "./projects.service";

const Id = (name = "id") => Param(name, ParseUUIDPipe);

@Controller(API_PREFIX)
export class ProjectsController {
  constructor(
    private readonly service: ProjectsService,
    private readonly categories: CategoriesService
  ) {}

  // ── Projects ──────────────────────────────────────────────────────────────

  @Get("projects")
  list(): Promise<ProjectSummary[]> {
    return this.service.list();
  }

  @Post("projects")
  create(
    @Body(new ZodBody(projectInputSchema)) body: ProjectData
  ): Promise<ProjectDetail> {
    return this.service.create(body);
  }

  @Get("projects/:id")
  get(@Id() id: string): Promise<ProjectDetail> {
    return this.service.get(id);
  }

  @Patch("projects/:id")
  update(
    @Id() id: string,
    @Body(new ZodBody(projectInputSchema)) body: ProjectData
  ): Promise<ProjectDetail> {
    return this.service.update(id, body);
  }

  @Delete("projects/:id")
  @HttpCode(204)
  remove(@Id() id: string): Promise<void> {
    return this.service.remove(id);
  }

  // ── Teams ─────────────────────────────────────────────────────────────────

  @Post("projects/:id/teams")
  createTeam(
    @Id() id: string,
    @Body(new ZodBody(teamInputSchema)) body: TeamData
  ): Promise<Team> {
    return this.service.createTeam(id, body);
  }

  @Patch("teams/:id")
  updateTeam(
    @Id() id: string,
    @Body(new ZodBody(teamInputSchema)) body: TeamData
  ): Promise<Team> {
    return this.service.updateTeam(id, body);
  }

  @Delete("teams/:id")
  @HttpCode(204)
  removeTeam(@Id() id: string): Promise<void> {
    return this.service.removeTeam(id);
  }

  // ── Jira Sources ──────────────────────────────────────────────────────────

  @Post("projects/:id/jira-sources")
  addJiraSource(
    @Id() id: string,
    @Body(new ZodBody(jiraSourceInputSchema)) body: JiraSourceData
  ): Promise<JiraSource> {
    return this.service.addJiraSource(id, body);
  }

  /** Asks Jira again whether the Jira Source exists. */
  @Post("jira-sources/:id/check")
  @HttpCode(200)
  recheckJiraSource(@Id() id: string): Promise<JiraSource> {
    return this.service.recheckJiraSource(id);
  }

  @Delete("jira-sources/:id")
  @HttpCode(204)
  removeJiraSource(@Id() id: string): Promise<void> {
    return this.service.removeJiraSource(id);
  }

  // ── Repositories ──────────────────────────────────────────────────────────

  @Post("projects/:id/repositories")
  addRepository(
    @Id() id: string,
    @Body(new ZodBody(repositoryInputSchema)) body: RepositoryData
  ): Promise<Repository> {
    return this.service.addRepository(id, body);
  }

  @Patch("repositories/:id")
  updateRepository(
    @Id() id: string,
    @Body(new ZodBody(repositoryUpdateSchema)) body: RepositoryUpdate
  ): Promise<Repository> {
    return this.service.updateRepository(id, body);
  }

  /** Asks GitLab again whether the Repository exists. */
  @Post("repositories/:id/check")
  @HttpCode(200)
  recheckRepository(@Id() id: string): Promise<Repository> {
    return this.service.recheckRepository(id);
  }

  @Delete("repositories/:id")
  @HttpCode(204)
  removeRepository(@Id() id: string): Promise<void> {
    return this.service.removeRepository(id);
  }

  /** Replaces the Repository's Environments and Deployment Paths. */
  @Put("repositories/:id/flow")
  replaceFlow(
    @Id() id: string,
    @Body(new ZodBody(repositoryFlowInputSchema)) body: RepositoryFlowData
  ): Promise<Repository> {
    return this.service.replaceFlow(id, body);
  }

  /** Every Repository as the screens name it, and the list of Categories. */
  @Get("repository-directory")
  directory(): Promise<RepositoryDirectory> {
    return this.service.directory();
  }

  // Ordering changes nothing there is to collect, so these two sit outside
  // the paths that ask for a refresh.

  @Put("repository-order/:id")
  orderRepositories(
    @Id() id: string,
    @Body(new ZodBody(repositoryOrderSchema)) body: RepositoryOrder
  ): Promise<ProjectDetail> {
    return this.service.orderRepositories(id, body.repositoryIds);
  }

  @Put("category-order")
  orderCategories(
    @Body(new ZodBody(categoryOrderSchema)) body: CategoryOrder
  ): Promise<Category[]> {
    return this.categories.order(body.categoryIds);
  }

  // ── Categories ────────────────────────────────────────────────────────────

  @Get("categories")
  listCategories(): Promise<Category[]> {
    return this.categories.list();
  }

  @Post("categories")
  createCategory(
    @Body(new ZodBody(categoryInputSchema)) body: CategoryData
  ): Promise<Category> {
    return this.categories.create(body);
  }

  @Patch("categories/:id")
  updateCategory(
    @Id() id: string,
    @Body(new ZodBody(categoryInputSchema)) body: CategoryData
  ): Promise<Category> {
    return this.categories.update(id, body);
  }

  @Delete("categories/:id")
  @HttpCode(204)
  removeCategory(@Id() id: string): Promise<void> {
    return this.categories.remove(id);
  }

  /** Excludes the Category's Repositories from what it starts without. */
  @Post("categories/:id/apply")
  @HttpCode(200)
  applyCategory(@Id() id: string): Promise<CategoryApplied> {
    return this.categories.apply(id);
  }
}
