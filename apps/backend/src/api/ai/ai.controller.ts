import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Post,
  Query,
  Sse,
  type MessageEvent,
} from "@nestjs/common";
import { Observable } from "rxjs";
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
  type DebtOrderInput,
  type DraftCommentInput,
  type FindingKey,
  type HandoverInput,
  type MergeRequestSummaryRuns,
  type MergeRequestSummaryStates,
  type OnboardingInput,
  type Writing,
  type WritingResponse,
  type Writings as WritingsList,
} from "@teamwise/contracts";

import { API_PREFIX } from "../../common/api";
import { ZodBody } from "../../common/zod-body.pipe";
import { FindingIssuesService } from "../insights/finding-issues.service";
import { AiService } from "./ai.service";
import { Writings, type WritingProgress } from "./writings";

/** How often a quiet stream of Writings says it is still there. */
const BEAT_MS = 25_000;

type SummaryInput = z.output<typeof mergeRequestSummaryInputSchema>;
type RisksInput = z.output<typeof sprintRisksInputSchema>;
type AskInput = z.output<typeof askInputSchema>;

/**
 * Reading a note never calls the model. Asking for a text (every POST here)
 * answers at once with the Writing that will produce it: the work goes on in
 * the backend, and whoever wants to see it come follows the Writings.
 */
@Controller(`${API_PREFIX}/ai`)
export class AiController {
  constructor(
    private readonly service: AiService,
    private readonly findingIssues: FindingIssuesService,
    private readonly writings: Writings
  ) {}

  // ── Writings ──────────────────────────────────────────────────────────────

  /** Every Writing under way, and those that ended in the last hour. */
  @Get("writings")
  allWritings(): WritingsList {
    return { writings: this.writings.all() };
  }

  /**
   * The Writings as they change: all of them first, then each one whenever
   * it moves, until the browser goes away or the backend stops.
   */
  @Sse("writings/events")
  events(): Observable<MessageEvent> {
    return new Observable((subscriber) => {
      subscriber.next({
        type: "writings",
        data: { writings: this.writings.all() } satisfies WritingsList,
      });
      const unwatch = this.writings.watch((writing) => {
        subscriber.next({
          type: "writing",
          data: { writing } satisfies WritingResponse,
        });
      });
      const beat = setInterval(() => {
        subscriber.next({ type: "beat", data: {} });
      }, BEAT_MS);
      const unstopped = this.writings.untilStopped(() => {
        subscriber.complete();
      });
      return () => {
        unwatch();
        unstopped();
        clearInterval(beat);
      };
    });
  }

  /** One Writing, answered once it has ended. */
  @Get("writings/:id")
  async endedWriting(
    @Param("id", ParseUUIDPipe) id: string
  ): Promise<WritingResponse> {
    return { writing: await this.writings.ended(id) };
  }

  /** Lets go of a Writing that ended, once its text was taken. */
  @Delete("writings/:id")
  @HttpCode(204)
  forgetWriting(@Param("id", ParseUUIDPipe) id: string): void {
    this.writings.forget(id);
  }

  // ── Notes ─────────────────────────────────────────────────────────────────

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
  @HttpCode(202)
  writeBriefing(): WritingResponse {
    return this.noteWriting("briefing", "daily", (progress) =>
      this.service.briefing({ generate: true, progress })
    );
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
  @HttpCode(202)
  writeRisks(
    @Body(new ZodBody(sprintRisksInputSchema)) body: RisksInput
  ): WritingResponse {
    return this.noteWriting("sprint_risks", body.projectId, (progress) =>
      this.service.sprintRisks(body.projectId, { generate: true, progress })
    );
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
  @HttpCode(202)
  summarise(
    @Body(new ZodBody(mergeRequestSummaryInputSchema)) body: SummaryInput
  ): WritingResponse {
    return this.noteWriting(
      "merge_request_summary",
      `${body.gitlabProjectId}!${body.iid}`,
      (progress) =>
        this.service.mergeRequestSummary(
          body.gitlabProjectId,
          body.iid,
          { regenerate: body.regenerate },
          progress
        )
    );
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
  @HttpCode(202)
  writeDebtOrder(
    @Body(new ZodBody(debtOrderInputSchema)) body: DebtOrderInput
  ): WritingResponse {
    return this.noteWriting("debt_order", body.repositoryId, (progress) =>
      this.service.debtOrder(body.repositoryId, { generate: true, progress })
    );
  }

  @Get("handover/:memberId")
  async storedHandover(
    @Param("memberId", ParseUUIDPipe) memberId: string
  ): Promise<{ note: AiNote | null }> {
    return { note: await this.service.handover(memberId, { generate: false }) };
  }

  @Post("handover")
  @HttpCode(202)
  writeHandover(
    @Body(new ZodBody(handoverInputSchema)) body: HandoverInput
  ): WritingResponse {
    return this.noteWriting("handover", body.memberId, (progress) =>
      this.service.handover(body.memberId, { generate: true, progress })
    );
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
  @HttpCode(202)
  writeOnboarding(
    @Body(new ZodBody(onboardingInputSchema)) body: OnboardingInput
  ): WritingResponse {
    return this.noteWriting(
      "onboarding",
      `${body.repositoryId}:${body.area}`,
      (progress) =>
        this.service.onboarding(body.repositoryId, body.area, {
          generate: true,
          progress,
        })
    );
  }

  // ── Answers and drafts ────────────────────────────────────────────────────

  @Post("ask")
  @HttpCode(202)
  ask(@Body(new ZodBody(askInputSchema)) body: AskInput): WritingResponse {
    return {
      writing: this.writings.start(
        "ask",
        body.conversation,
        async (progress) => ({
          answer: await this.service.ask(body.messages, progress),
        })
      ),
    };
  }

  @Post("draft-comment")
  @HttpCode(202)
  draft(
    @Body(new ZodBody(draftCommentInputSchema)) body: DraftCommentInput
  ): WritingResponse {
    const { target } = body;
    return {
      writing: this.writings.start(
        "draft_comment",
        target.type === "jira_issue" ? target.issueKey : target.reference,
        async (progress) => ({
          comment: await this.service.draftComment(
            target,
            body.intent,
            progress
          ),
        })
      ),
    };
  }

  @Post("draft-finding-issue")
  @HttpCode(202)
  draftFindingIssue(
    @Body(new ZodBody(findingKeySchema)) body: FindingKey
  ): WritingResponse {
    return {
      writing: this.writings.start(
        "draft_finding_issue",
        body.key,
        async (progress) => {
          progress.step("Reading the Finding's figures");
          const { facts } = await this.findingIssues.facts(body.key);
          return {
            issue: await this.service.draftFindingIssue(facts, progress),
          };
        }
      ),
    };
  }

  /** A note being written, as the Writing its kind and subject name. */
  private noteWriting(
    kind: Writing["kind"],
    subject: string,
    write: (progress: WritingProgress) => Promise<AiNote | null>
  ): WritingResponse {
    return {
      writing: this.writings.start(kind, subject, async (progress) => ({
        note: await write(progress),
      })),
    };
  }
}
