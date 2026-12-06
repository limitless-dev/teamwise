import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from "@nestjs/common";

import {
  acceptFindingSchema,
  areasInputSchema,
  authorSortingsSchema,
  findingIssueInputSchema,
  findingKeySchema,
  type AcceptFinding,
  type AreasInput,
  type AuthorSortings,
  type AuthorsView,
  type DebtView,
  type FindingIssueInput,
  type FindingIssueOptions,
  type FindingIssueResult,
  type FindingKey,
  type KnowledgeView,
  type RepositoryAreas,
} from "@teamwise/contracts";

import { API_PREFIX } from "../../common/api";
import { ZodBody } from "../../common/zod-body.pipe";
import { FindingIssuesService } from "./finding-issues.service";
import { InsightsService } from "./insights.service";

@Controller(`${API_PREFIX}/insights`)
export class InsightsController {
  constructor(
    private readonly insights: InsightsService,
    private readonly issues: FindingIssuesService
  ) {}

  @Get("debt")
  debt(): Promise<DebtView> {
    return this.insights.debt();
  }

  @Get("knowledge")
  knowledge(
    @Query("without", new ParseUUIDPipe({ optional: true })) without?: string
  ): Promise<KnowledgeView> {
    return this.insights.knowledge(without ?? null);
  }

  @Post("findings/accept")
  @HttpCode(204)
  async accept(@Body(new ZodBody(acceptFindingSchema)) body: AcceptFinding) {
    await this.insights.accept(body.key, body.reason);
  }

  @Post("findings/reopen")
  @HttpCode(204)
  async reopen(@Body(new ZodBody(findingKeySchema)) body: FindingKey) {
    await this.insights.reopen(body.key);
  }

  /** What the dialog shows before a Finding becomes a Jira issue. */
  @Get("findings/issue")
  issueOptions(@Query("key") key = ""): Promise<FindingIssueOptions> {
    return this.issues.options(key);
  }

  @Post("findings/issue")
  @HttpCode(200)
  createIssue(
    @Body(new ZodBody(findingIssueInputSchema)) body: FindingIssueInput
  ): Promise<FindingIssueResult> {
    return this.issues.create(body);
  }

  @Get("authors")
  authors(): Promise<AuthorsView> {
    return this.insights.authors();
  }

  @Put("authors")
  sortAuthors(
    @Body(new ZodBody(authorSortingsSchema)) body: AuthorSortings
  ): Promise<AuthorsView> {
    return this.insights.sortAuthors(body.authors);
  }

  @Get("areas/:repositoryId")
  areas(
    @Param("repositoryId", ParseUUIDPipe) repositoryId: string
  ): Promise<RepositoryAreas> {
    return this.insights.areas(repositoryId);
  }

  @Put("areas/:repositoryId")
  replaceAreas(
    @Param("repositoryId", ParseUUIDPipe) repositoryId: string,
    @Body(new ZodBody(areasInputSchema)) body: AreasInput
  ): Promise<RepositoryAreas> {
    return this.insights.replaceAreas(repositoryId, body.areas);
  }
}
