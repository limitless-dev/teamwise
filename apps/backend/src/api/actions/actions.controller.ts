import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Post,
} from "@nestjs/common";

import {
  jiraAssignInputSchema,
  jiraBulkInputSchema,
  jiraBulkOptionsInputSchema,
  jiraCommentInputSchema,
  jiraTransitionInputSchema,
  mergeRequestCommentInputSchema,
  type ActionLogEntry,
  type ActionResult,
  type JiraAssignInput,
  type JiraBulkInput,
  type JiraBulkOptions,
  type JiraBulkOptionsInput,
  type JiraBulkResult,
  type JiraCommentInput,
  type JiraIssueOptions,
  type JiraTransitionInput,
  type MergeRequestCommentInput,
  type MergeRequestOptions,
} from "@teamwise/contracts";

import { API_PREFIX } from "../../common/api";
import { ZodBody } from "../../common/zod-body.pipe";
import { ActionsService } from "./actions.service";

/** An issue key goes into JQL and a URL, so only a real key is let through. */
function issueKey(raw: string): string {
  const key = raw.trim().toUpperCase();
  if (!/^[A-Z][A-Z0-9_]*-\d+$/.test(key)) {
    throw new BadRequestException(`"${raw}" is not a Jira issue key.`);
  }
  return key;
}

const Int = (name: string) => Param(name, ParseIntPipe);

@Controller(`${API_PREFIX}/actions`)
export class ActionsController {
  constructor(private readonly service: ActionsService) {}

  @Get("log")
  log(): Promise<ActionLogEntry[]> {
    return this.service.log();
  }

  @Get("jira/issues/:key")
  jiraIssue(@Param("key") key: string): Promise<JiraIssueOptions> {
    return this.service.jiraIssueOptions(issueKey(key));
  }

  @Post("jira/issues/:key/comment")
  async commentOnIssue(
    @Param("key") key: string,
    @Body(new ZodBody(jiraCommentInputSchema)) body: JiraCommentInput
  ): Promise<ActionResult> {
    return {
      entry: await this.service.commentOnIssue(issueKey(key), body.body),
    };
  }

  @Post("jira/issues/:key/transition")
  async transitionIssue(
    @Param("key") key: string,
    @Body(new ZodBody(jiraTransitionInputSchema)) body: JiraTransitionInput
  ): Promise<ActionResult> {
    return {
      entry: await this.service.transitionIssue(
        issueKey(key),
        body.transitionId,
        body.toStatus
      ),
    };
  }

  @Post("jira/issues/:key/assign")
  async assignIssue(
    @Param("key") key: string,
    @Body(new ZodBody(jiraAssignInputSchema)) body: JiraAssignInput
  ): Promise<ActionResult> {
    return {
      entry: await this.service.assignIssue(issueKey(key), body.memberId),
    };
  }

  /** A read, sent as a POST because it names many issues. */
  @Post("jira/bulk/options")
  @HttpCode(200)
  jiraBulkOptions(
    @Body(new ZodBody(jiraBulkOptionsInputSchema))
    body: JiraBulkOptionsInput
  ): Promise<JiraBulkOptions> {
    return this.service.jiraBulkOptions(body.issueKeys);
  }

  @Post("jira/bulk")
  @HttpCode(200)
  jiraBulk(
    @Body(new ZodBody(jiraBulkInputSchema))
    body: JiraBulkInput
  ): Promise<JiraBulkResult> {
    return this.service.bulkChangeIssues(body.issueKeys, body.change);
  }

  @Get("gitlab/merge-requests/:projectId/:iid")
  mergeRequest(
    @Int("projectId") projectId: number,
    @Int("iid") iid: number
  ): Promise<MergeRequestOptions> {
    return this.service.mergeRequestOptions(projectId, iid);
  }

  @Post("gitlab/merge-requests/:projectId/:iid/approve")
  async approve(
    @Int("projectId") projectId: number,
    @Int("iid") iid: number
  ): Promise<ActionResult> {
    return { entry: await this.service.approveMergeRequest(projectId, iid) };
  }

  @Post("gitlab/merge-requests/:projectId/:iid/comment")
  async commentOnMergeRequest(
    @Int("projectId") projectId: number,
    @Int("iid") iid: number,
    @Body(new ZodBody(mergeRequestCommentInputSchema))
    body: MergeRequestCommentInput
  ): Promise<ActionResult> {
    return {
      entry: await this.service.commentOnMergeRequest(
        projectId,
        iid,
        body.body
      ),
    };
  }
}
