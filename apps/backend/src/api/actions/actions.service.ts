import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";

import {
  placeholderTest,
  type ActionLogEntry,
  type AssigneeChoice,
  type JiraBulkChange,
  type JiraBulkOptions,
  type JiraBulkResult,
  type JiraIssueOptions,
  type MergeRequestOptions,
  type PollingKind,
} from "@teamwise/contracts";

import {
  excerpt,
  mapLimit,
  mergeRequestReference,
} from "../../collect/helpers";
import { JiraFields } from "../../collect/jira-fields";
import { JiraLinks } from "../../collect/jira-links";
import { RefreshService } from "../../collect/refresh.service";
import { GitlabClient } from "../../integrations/gitlab/gitlab.client";
import { IntegrationError } from "../../integrations/http/integration-error";
import { JiraClient } from "../../integrations/jira/jira.client";
import { PrismaService } from "../../shared/prisma/prisma.service";
import { IdentityService } from "../app-info/identity.service";
import { SettingsService } from "../settings/settings.service";

const SCOPES_CACHE_MS = 10 * 60_000;
/** How many issues of one bulk change are with Jira at the same time. */
const BULK_PARALLEL = 4;
/** Jira moves at most this many issues between sprints in one call. */
const MOVE_BATCH = 50;
const KEYS_PER_SEARCH = 40;

type BulkOutcome = JiraBulkResult["results"][number];
/** What one write is recorded as. */
type WriteRecord = {
  system: "jira" | "gitlab";
  action: string;
  target: string;
  summary: string;
};

const reasonOf = (error: unknown) =>
  error instanceof IntegrationError
    ? `${error.message}${error.detail ? ` ${excerpt(error.detail, 200)}` : ""}`
    : error instanceof Error
      ? error.message
      : String(error);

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
    private readonly fields: JiraFields,
    private readonly refresh: RefreshService,
    private readonly settings: SettingsService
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
      assigneeUsername: issue.fields.assignee?.name ?? null,
      url: this.links.issue(issue.key),
      transitions: transitions.data.transitions.map((transition) => ({
        id: transition.id,
        name: transition.name,
        toStatus: transition.to?.name ?? transition.name,
      })),
    };
  }

  /**
   * Several issues as Jira has them now, each with the status changes open
   * to it, in the order asked for. A key Jira does not have fails the read.
   */
  async jiraBulkOptions(keys: string[]): Promise<JiraBulkOptions> {
    const [issues, transitions] = await Promise.all([
      this.readIssues(keys),
      mapLimit(keys, BULK_PARALLEL, (key) => this.jira.listTransitions(key)),
    ]);
    return {
      issues: keys.map((key, index) => {
        const issue = issues.get(key);
        if (!issue) throw new NotFoundException(`Jira has no issue ${key}.`);
        return {
          key,
          summary: issue.fields.summary ?? key,
          status: issue.fields.status?.name ?? null,
          assignee: issue.fields.assignee?.displayName ?? null,
          assigneeUsername: issue.fields.assignee?.name ?? null,
          url: this.links.issue(key),
          transitions: transitions[index]!.data.transitions.map((t) => ({
            id: t.id,
            name: t.name,
            toStatus: t.to?.name ?? t.name,
          })),
        };
      }),
    };
  }

  private async readIssues(keys: string[]) {
    const found = new Map<
      string,
      Awaited<ReturnType<JiraClient["searchAllIssues"]>>["issues"][number]
    >();
    for (let start = 0; start < keys.length; start += KEYS_PER_SEARCH) {
      const batch = keys.slice(start, start + KEYS_PER_SEARCH);
      const { issues } = await this.jira.searchAllIssues({
        jql: `key in (${batch.join(", ")})`,
        fields: ["summary", "status", "assignee"],
        limit: batch.length,
      });
      for (const issue of issues) found.set(issue.key, issue);
    }
    return found;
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
    const { username, name } = await this.personFor(
      memberId ? { who: "member", memberId } : { who: "nobody" }
    );
    return this.record(
      {
        system: "jira",
        action: "assign",
        target: key,
        summary: username ? `Assigned to ${name}` : "Left unassigned",
        refresh: ["attention", "sprints"],
      },
      () => this.jira.assignIssue(key, username)
    );
  }

  /** The Jira user a choice of assignee stands for; nobody has no username. */
  private async personFor(
    choice: AssigneeChoice
  ): Promise<{ username: string | null; name: string }> {
    if (choice.who === "nobody") return { username: null, name: "nobody" };
    if (choice.who === "me") {
      const { jira } = await this.identity.get();
      if (jira.status !== "ok") {
        throw new BadRequestException(
          "Jira did not say who you are, so nothing can be given to you."
        );
      }
      return { username: jira.username, name: jira.displayName };
    }
    const member = await this.prisma.member.findUnique({
      where: { id: choice.memberId },
    });
    if (!member) throw new NotFoundException("That Member no longer exists.");
    if (!member.jiraUsername) {
      throw new NotFoundException(
        `${member.displayName} has no Jira username. Add it under Settings > Members.`
      );
    }
    return { username: member.jiraUsername, name: member.displayName };
  }

  /**
   * One change to several issues, on a single confirmation. Each issue is
   * its own write and its own record, and one that Jira refuses does not
   * stop the others: what came of each is in the answer.
   */
  async bulkChangeIssues(
    keys: string[],
    change: JiraBulkChange
  ): Promise<JiraBulkResult> {
    const issueKeys = [...new Set(keys)];
    const results = await this.sendBulk(issueKeys, change);
    if (results.some((result) => result.succeeded)) {
      this.refresh.collectAfterWrite(["attention", "sprints"]);
    }
    return { results };
  }

  private async sendBulk(
    keys: string[],
    change: JiraBulkChange
  ): Promise<BulkOutcome[]> {
    const each = (
      action: string,
      summary: (key: string) => string,
      send: (key: string) => Promise<unknown>
    ) =>
      mapLimit(keys, BULK_PARALLEL, (key) =>
        this.outcome(key, action, summary(key), () => send(key))
      );

    switch (change.type) {
      case "assign": {
        const { username, name } = await this.personFor(change.to);
        return each(
          "assign",
          () => (username ? `Assigned to ${name}` : "Left unassigned"),
          (key) => this.jira.assignIssue(key, username)
        );
      }
      case "assign_each": {
        // Each person is looked up once, however many issues they get.
        const people = await Promise.all(
          change.shares.map((share) => this.personFor(share.to))
        );
        const personOf = new Map<string, (typeof people)[number]>();
        change.shares.forEach((share, index) => {
          for (const key of share.issueKeys) {
            if (!personOf.has(key)) personOf.set(key, people[index]!);
          }
        });
        return mapLimit(keys, BULK_PARALLEL, async (key) => {
          const person = personOf.get(key);
          if (!person) {
            // Nothing was sent, so there is nothing to record.
            return failed(key, "Not assigned", "Nobody was chosen for it.");
          }
          return this.outcome(
            key,
            "assign",
            person.username ? `Assigned to ${person.name}` : "Left unassigned",
            () => this.jira.assignIssue(key, person.username)
          );
        });
      }
      case "assign_qa": {
        const { qa } = await this.fields.find();
        if (!qa) {
          throw new BadRequestException(
            "Teamwise found no QA field in Jira. If yours has one under another name, set JIRA_QA_FIELD in the .env file."
          );
        }
        const { username, name } = await this.personFor(change.to);
        const person = username ? { name: username } : null;
        const value = qa.many ? (person ? [person] : []) : person;
        return each(
          "assign_qa",
          () => (username ? `${qa.name} set to ${name}` : `${qa.name} cleared`),
          (key) => this.jira.setIssueFields(key, { [qa.id]: value })
        );
      }
      case "transition": {
        const summary = `Moved to ${change.toStatus}`;
        const wanted = change.toStatus.toLowerCase();
        return mapLimit(keys, BULK_PARALLEL, async (key) => {
          // Which transition leads there differs from one workflow, and
          // from one status, to the next: each issue is asked for its own.
          let transitionId: string | undefined;
          try {
            const open = await this.jira.listTransitions(key);
            transitionId = open.data.transitions.find(
              (t) => (t.to?.name ?? t.name).toLowerCase() === wanted
            )?.id;
          } catch (error) {
            return failed(key, summary, reasonOf(error));
          }
          if (!transitionId) {
            // Nothing was sent, so there is nothing to record.
            return failed(
              key,
              summary,
              `Jira offers you no change to ${change.toStatus} from where this issue is.`
            );
          }
          const id = transitionId;
          return this.outcome(key, "transition", summary, () =>
            this.jira.transitionIssue(key, id)
          );
        });
      }
      case "move": {
        const { sprintId } = change;
        const summary =
          sprintId === null
            ? "Moved to the Backlog"
            : `Moved to ${change.sprintName ?? `sprint ${sprintId}`}`;
        const results: BulkOutcome[] = [];
        // Jira takes these as a list, and takes or refuses the list whole.
        for (let start = 0; start < keys.length; start += MOVE_BATCH) {
          const batch = keys.slice(start, start + MOVE_BATCH);
          let error: unknown = null;
          try {
            await (sprintId === null
              ? this.jira.moveToBacklog(batch)
              : this.jira.moveToSprint(sprintId, batch));
          } catch (caught) {
            error = caught;
          }
          for (const key of batch) {
            await this.keep(
              { system: "jira", action: "move", target: key, summary },
              error
            );
            results.push(
              error === null
                ? { issueKey: key, succeeded: true, summary, error: null }
                : failed(key, summary, reasonOf(error))
            );
          }
        }
        return results;
      }
      case "comment": {
        const [issues, { placeholders }] = await Promise.all([
          change.mentionAssignee ? this.readIssues(keys) : null,
          this.settings.get(),
        ]);
        const isPlaceholder = placeholderTest(placeholders);
        // A Placeholder holds nothing, so there is nobody to ask.
        const bodyFor = (key: string) => {
          const assignee = issues?.get(key)?.fields.assignee?.name;
          return assignee && !isPlaceholder(assignee)
            ? `[~${assignee}] ${change.body}`
            : change.body;
        };
        return each(
          "comment",
          (key) => `Commented: ${excerpt(bodyFor(key), 200)}`,
          (key) => this.jira.addComment(key, bodyFor(key))
        );
      }
    }
  }

  /** One issue's write of a bulk change: sent, recorded, and never thrown. */
  private async outcome(
    key: string,
    action: string,
    summary: string,
    send: () => Promise<unknown>
  ): Promise<BulkOutcome> {
    let error: unknown = null;
    try {
      await send();
    } catch (caught) {
      error = caught;
    }
    await this.keep({ system: "jira", action, target: key, summary }, error);
    return error === null
      ? { issueKey: key, succeeded: true, summary, error: null }
      : failed(key, summary, reasonOf(error));
  }

  /**
   * A new Jira issue. Recorded under the project until Jira has given it a
   * key, so a refused create is in the record too.
   */
  async createIssue(issue: {
    projectKey: string;
    issueType: string;
    summary: string;
    description: string;
    /** What it was created for, e.g. "for the debt in src/billing/vat.ts". */
    purpose: string;
  }): Promise<{ entry: ActionLogEntry; issueKey: string }> {
    const { purpose, ...fields } = issue;
    const what = {
      system: "jira" as const,
      action: "create",
      summary: `Created a ${fields.issueType} ${purpose}: ${excerpt(fields.summary, 160)}`,
    };
    let issueKey: string;
    try {
      issueKey = (await this.jira.createIssue(fields)).data.key;
    } catch (error) {
      await this.keep({ ...what, target: fields.projectKey }, error);
      throw error;
    }
    const entry = await this.keep({ ...what, target: issueKey }, null);
    return { entry, issueKey };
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
    what: WriteRecord & { refresh: PollingKind[] },
    send: () => Promise<unknown>
  ): Promise<ActionLogEntry> {
    const { refresh, ...fields } = what;
    try {
      await send();
    } catch (error) {
      await this.keep(fields, error);
      throw error;
    }
    const entry = await this.keep(fields, null);
    // So the screens show the change without waiting for the next refresh.
    this.refresh.collectAfterWrite(refresh);
    return entry;
  }

  /** Records one write that was sent; `error` is what came back, if it failed. */
  private async keep(
    fields: WriteRecord,
    error: unknown
  ): Promise<ActionLogEntry> {
    const row = await this.prisma.actionLog.create({
      data:
        error === null
          ? { ...fields, succeeded: true }
          : { ...fields, succeeded: false, error: reasonOf(error) },
    });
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

const failed = (
  issueKey: string,
  summary: string,
  error: string
): BulkOutcome => ({ issueKey, succeeded: false, summary, error });
