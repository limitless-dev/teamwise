import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
} from "@nestjs/common";
import type { z } from "zod";

import {
  askInputSchema,
  draftCommentInputSchema,
  mergeRequestSummaryInputSchema,
  sprintRisksInputSchema,
  type AiNote,
  type AiStatus,
  type AskAnswer,
  type AskInput,
  type DraftComment,
  type DraftCommentInput,
} from "@teamwise/contracts";

import { API_PREFIX } from "../../common/api";
import { ZodBody } from "../../common/zod-body.pipe";
import { AiService } from "./ai.service";

type SummaryInput = z.output<typeof mergeRequestSummaryInputSchema>;
type RisksInput = z.output<typeof sprintRisksInputSchema>;

@Controller(`${API_PREFIX}/ai`)
export class AiController {
  constructor(private readonly service: AiService) {}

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
}
