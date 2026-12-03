import { Injectable, NotFoundException } from "@nestjs/common";

import type {
  ActionLogEntry,
  JiraIssueOptions,
  MergeRequestOptions,
  PollingKind,
} from "@teamwise/contracts";

import { excerpt, mergeRequestReference } from "../../collect/helpers";
import { JiraLinks } from "../../collect/jira-links";
import { RefreshService } from "../../collect/refresh.service";
import { GitlabClient } from "../../integrations/gitlab/gitlab.client";
import { IntegrationError } from "../../integrations/http/integration-error";
import { JiraClient } from "../../integrations/jira/jira.client";
import { PrismaService } from "../../shared/prisma/prisma.service";
import { IdentityService } from "../app-info/identity.service";

const SCOPES_CACHE_MS = 10 * 60_000;

/**
 * The few writes teamwise makes to Jira and GitLab. Each is one explicit
 * request from the team lead, made after they saw exactly what would be
 * sent, and each is recorded, whether it worked or not. Nothing here is
 * called by a background job or by an AI feature.
 */
@Injectable()
export class ActionsService {
  private scopes: { at: number; canWrite: boolean } | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jira: JiraClient,
    private readonly gitlab: GitlabClient,
    private readonly identity: IdentityService,
    private readonly links: JiraLinks,
    private readonly refresh: RefreshService
  ) {}

  // ── Reading what can be done ──────────────────────────────────────────────

  async jiraIssueOptions(key: string): Promise<JiraIssueOptions> {
    const [found, transitions] = await Promise.all([
      this.jira.searchIssues({ jql: `key in (${key})`, maxResults: 1 }),
      this.jira.listTransitions(key),
    ]);
    const issue = found.data.issues[0];
    if (!issue) throw new NotFoundException(`Jira has no issue ${key}.`);
    return {
      key: issue.key,
      summary: issue.fields.summary ?? issue.key,
      status: issue.fields.status?.name ?? null,
      assignee: issue.fields.assignee?.displayName ?? null,
      url: this.links.issue(issue.key),
      transitions: transitions.data.transitions.map((transition) => ({
        id: transition.id,
        name: transition.name,
        toStatus: transition.to?.name ?? transition.name,
      })),
    };
  }

  async mergeRequestOptions(
    gitlabProjectId: number,
    iid: number
  ): Promise<MergeRequestOptions> {
    const [mr, approvals, identity, canWrite] = await Promise.all([
      this.gitlab.getMergeRequest(gitlabProjectId, iid),
      this.gitlab.getMergeRequestApprovals(gitlabProjectId, iid),
      this.identity.get(),
      this.canWriteToGitlab(),
    ]);
    const me =
      identity.gitlab.status === "ok" ? identity.gitlab.username : null;
    const approvers = (approvals.data.approved_by ?? [])
      .map((entry) => entry.user)
      .filter((user) => user !== null && user !== undefined);
    return {
      reference: mergeRequestReference(mr.data.web_url, mr.data.iid),
      title: mr.data.title,
      url: mr.data.web_url,
      state: mr.data.state,
      draft: mr.data.draft ?? false,
      hasConflicts: mr.data.has_conflicts ?? false,
      pipelineStatus: mr.data.head_pipeline?.status ?? null,
      approvedBy: approvers.map((user) => user.name ?? user.username),
      approvedByMe: approvers.some((user) => user.username === me),
      canWrite,
    };
  }

  /** GitLab accepts writes only from a token with the `api` scope. */
  private async canWriteToGitlab(): Promise<boolean> {
    if (this.scopes && Date.now() - this.scopes.at < SCOPES_CACHE_MS) {
      return this.scopes.canWrite;
    }
    let canWrite = true;
    try {
      const token = await this.gitlab.tokenSelf();
      canWrite = token.data.scopes.includes("api");
    } catch {
      // An older GitLab cannot describe its token. Assume it may write and
      // let GitLab refuse the write itself if it may not.
    }
    this.scopes = { at: Date.now(), canWrite };
    return canWrite;
  }

  // ── Writes ────────────────────────────────────────────────────────────────

  commentOnIssue(key: string, body: string) {
    return this.record(
      {
        system: "jira",
        action: "comment",
        target: key,
        summary: `Commented: ${excerpt(body, 200)}`,
        refresh: ["attention"],
      },
      () => this.jira.addComment(key, body)
    );
  }

  transitionIssue(key: string, transitionId: string, toStatus: string) {
    return this.record(
      {
        system: "jira",
        action: "transition",
        target: key,
        summary: `Moved to ${toStatus}`,
        refresh: ["attention", "sprints"],
      },
      () => this.jira.transitionIssue(key, transitionId)
    );
  }

  async assignIssue(key: string, memberId: string | null) {
    let username: string | null = null;
    let name = "nobody";
    if (memberId) {
      const member = await this.prisma.member.findUnique({
        where: { id: memberId },
      });
      if (!member) throw new NotFoundException("That Member no longer exists.");
      if (!member.jiraUsername) {
        throw new NotFoundException(
          `${member.displayName} has no Jira username. Add it under Settings > Members.`
        );
      }
      username = member.jiraUsername;
      name = member.displayName;
    }
    return this.record(
      {
        system: "jira",
        action: "assign",
        target: key,
        summary: memberId ? `Assigned to ${name}` : "Left unassigned",
        refresh: ["attention", "sprints"],
      },
      () => this.jira.assignIssue(key, username)
    );
  }

  async approveMergeRequest(gitlabProjectId: number, iid: number) {
    return this.record(
      {
        system: "gitlab",
        action: "approve",
        target: await this.reference(gitlabProjectId, iid),
        summary: "Approved",
        refresh: ["attention", "mergeRequests"],
      },
      () => this.gitlab.approveMergeRequest(gitlabProjectId, iid)
    );
  }

  async commentOnMergeRequest(
    gitlabProjectId: number,
    iid: number,
    body: string
  ) {
    return this.record(
      {
        system: "gitlab",
        action: "comment",
        target: await this.reference(gitlabProjectId, iid),
        summary: `Commented: ${excerpt(body, 200)}`,
        refresh: ["attention", "mergeRequests"],
      },
      () => this.gitlab.addMergeRequestNote(gitlabProjectId, iid, body)
    );
  }

  async log(): Promise<ActionLogEntry[]> {
    const rows = await this.prisma.actionLog.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    return rows.map((row) => this.toEntry(row));
  }

  private async reference(gitlabProjectId: number, iid: number) {
    const mr = await this.gitlab.getMergeRequest(gitlabProjectId, iid);
    return mergeRequestReference(mr.data.web_url, iid);
  }

  /** Sends one write and records how it went. A failure is still thrown. */
  private async record(
    what: {
      system: "jira" | "gitlab";
      action: string;
      target: string;
      summary: string;
      refresh: PollingKind[];
    },
    send: () => Promise<unknown>
  ): Promise<ActionLogEntry> {
    const { refresh, ...fields } = what;
    try {
      await send();
    } catch (error) {
      await this.prisma.actionLog.create({
        data: {
          ...fields,
          succeeded: false,
          error:
            error instanceof IntegrationError
              ? `${error.message}${error.detail ? ` ${excerpt(error.detail, 200)}` : ""}`
              : String(error),
        },
      });
      throw error;
    }
    const row = await this.prisma.actionLog.create({
      data: { ...fields, succeeded: true },
    });
    // So the screens show the change without waiting for the next refresh.
    void this.refresh.runAll(refresh);
    return this.toEntry(row);
  }

  private toEntry(row: {
    id: string;
    system: string;
    action: string;
    target: string;
    summary: string;
    succeeded: boolean;
    error: string | null;
    createdAt: Date;
  }): ActionLogEntry {
    return {
      id: row.id,
      system: row.system === "jira" ? "jira" : "gitlab",
      action: row.action,
      target: row.target,
      summary: row.summary,
      succeeded: row.succeeded,
      error: row.error,
      createdAt: row.createdAt.toISOString(),
    };
  }
}
