import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Post,
  Query,
} from "@nestjs/common";
import type { z } from "zod";

import {
  askInputSchema,
  debtOrderInputSchema,
  draftCommentInputSchema,
  findingKeySchema,
  handoverInputSchema,
  mergeRequestSummaryInputSchema,
  onboardingInputSchema,
  sprintRisksInputSchema,
  type AiNote,
  type AiStatus,
  type AskAnswer,
  type AskInput,
  type DebtOrderInput,
  type DraftComment,
  type DraftCommentInput,
  type FindingIssueDraft,
  type FindingKey,
  type HandoverInput,
  type MergeRequestSummaryRuns,
  type MergeRequestSummaryStates,
  type OnboardingInput,
} from "@teamwise/contracts";

import { API_PREFIX } from "../../common/api";
import { ZodBody } from "../../common/zod-body.pipe";
import { FindingIssuesService } from "../insights/finding-issues.service";
import { AiService } from "./ai.service";

type SummaryInput = z.output<typeof mergeRequestSummaryInputSchema>;
type RisksInput = z.output<typeof sprintRisksInputSchema>;

@Controller(`${API_PREFIX}/ai`)
export class AiController {
  constructor(
    private readonly service: AiService,
    private readonly findingIssues: FindingIssuesService
  ) {}

  @Get("status")
  status(): Promise<AiStatus> {
    return this.service.status();
  }

  /** The briefing last written, if any. Reading never calls the model. */
  @Get("briefing")
  async storedBriefing(): Promise<{ note: AiNote | null }> {
    return { note: await this.service.briefing({ generate: false }) };
  }

  @Post("briefing")
  async writeBriefing(): Promise<{ note: AiNote | null }> {
    return { note: await this.service.briefing({ generate: true }) };
  }

  @Get("sprint-risks/:projectId")
  async storedRisks(
    @Param("projectId", ParseUUIDPipe) projectId: string
  ): Promise<{ note: AiNote | null }> {
    return {
      note: await this.service.sprintRisks(projectId, { generate: false }),
    };
  }

  @Post("sprint-risks")
  async writeRisks(
    @Body(new ZodBody(sprintRisksInputSchema)) body: RisksInput
  ): Promise<{ note: AiNote | null }> {
    return {
      note: await this.service.sprintRisks(body.projectId, { generate: true }),
    };
  }

  /** Which Merge Requests were summarised. Reading never calls the model. */
  @Get("merge-request-summaries")
  async summaries(): Promise<MergeRequestSummaryStates> {
    return { summaries: await this.service.mergeRequestSummaryStates() };
  }

  /** Every summary kept of one Merge Request, the newest first. */
  @Get("merge-request-summaries/:projectId/:iid")
  async summaryRuns(
    @Param("projectId", ParseIntPipe) projectId: number,
    @Param("iid", ParseIntPipe) iid: number
  ): Promise<MergeRequestSummaryRuns> {
    return {
      runs: await this.service.mergeRequestSummaryRuns(projectId, iid),
    };
  }

  @Post("merge-request-summary")
  async summarise(
    @Body(new ZodBody(mergeRequestSummaryInputSchema)) body: SummaryInput
  ): Promise<{ note: AiNote }> {
    return {
      note: await this.service.mergeRequestSummary(
        body.gitlabProjectId,
        body.iid,
        { regenerate: body.regenerate }
      ),
    };
  }

  /** A model's order of a Repository's Findings, if one was written. */
  @Get("debt-order/:repositoryId")
  async storedDebtOrder(
    @Param("repositoryId", ParseUUIDPipe) repositoryId: string
  ): Promise<{ note: AiNote | null }> {
    return {
      note: await this.service.debtOrder(repositoryId, { generate: false }),
    };
  }

  @Post("debt-order")
  async writeDebtOrder(
    @Body(new ZodBody(debtOrderInputSchema)) body: DebtOrderInput
  ): Promise<{ note: AiNote | null }> {
    return {
      note: await this.service.debtOrder(body.repositoryId, { generate: true }),
    };
  }

  @Get("handover/:memberId")
  async storedHandover(
    @Param("memberId", ParseUUIDPipe) memberId: string
  ): Promise<{ note: AiNote | null }> {
    return { note: await this.service.handover(memberId, { generate: false }) };
  }

  @Post("handover")
  async writeHandover(
    @Body(new ZodBody(handoverInputSchema)) body: HandoverInput
  ): Promise<{ note: AiNote | null }> {
    return {
      note: await this.service.handover(body.memberId, { generate: true }),
    };
  }

  @Get("onboarding/:repositoryId")
  async storedOnboarding(
    @Param("repositoryId", ParseUUIDPipe) repositoryId: string,
    @Query("area") area = ""
  ): Promise<{ note: AiNote | null }> {
    return {
      note: await this.service.onboarding(repositoryId, area, {
        generate: false,
      }),
    };
  }

  @Post("onboarding")
  async writeOnboarding(
    @Body(new ZodBody(onboardingInputSchema)) body: OnboardingInput
  ): Promise<{ note: AiNote | null }> {
    return {
      note: await this.service.onboarding(body.repositoryId, body.area, {
        generate: true,
      }),
    };
  }

  @Post("ask")
  ask(@Body(new ZodBody(askInputSchema)) body: AskInput): Promise<AskAnswer> {
    return this.service.ask(body.messages);
  }

  @Post("draft-comment")
  draft(
    @Body(new ZodBody(draftCommentInputSchema)) body: DraftCommentInput
  ): Promise<DraftComment> {
    return this.service.draftComment(body.target, body.intent);
  }

  @Post("draft-finding-issue")
  async draftFindingIssue(
    @Body(new ZodBody(findingKeySchema)) body: FindingKey
  ): Promise<FindingIssueDraft> {
    const { facts } = await this.findingIssues.facts(body.key);
    return this.service.draftFindingIssue(facts);
  }
}
