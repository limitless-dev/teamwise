import { Injectable } from "@nestjs/common";

import type { ActionTarget } from "@teamwise/contracts";

import { IdentityService } from "../api/app-info/identity.service";
import { GitlabClient } from "../integrations/gitlab/gitlab.client";
import type {
  GitlabMergeRequest,
  GitlabTodo,
} from "../integrations/gitlab/gitlab.schemas";
import { JiraClient } from "../integrations/jira/jira.client";
import type { Collected, Collector } from "./collector";
import {
  excerpt,
  mapLimit,
  mergeRequestReference,
  ProblemLog,
  toIso,
} from "./helpers";
import { JiraLinks } from "./jira-links";
import type {
  CollectedAttentionItem as AttentionItem,
  AttentionSnapshot,
} from "./snapshots";
import type { Workspace } from "./workspace";

/** How a GitLab to-do reads when it is not a mention or a review request. */
const TODO_LABELS: Record<string, string> = {
  assigned: "Assigned to you",
  build_failed: "The pipeline failed",
  marked: "You marked this as a to-do",
  approval_required: "Your approval is required",
  unmergeable: "It cannot be merged as it stands",
  merge_train_removed: "Removed from the merge train",
  member_access_requested: "Someone asked for access",
  review_submitted: "A review was submitted",
  added_approver: "You were added as an approver",
};

const MENTION_DAYS = 30;

type Mention = Pick<AttentionItem, "key" | "detail" | "actor" | "occurredAt">;

/**
 * What is aimed at the team lead personally: GitLab to-dos and review
 * requests, their own Merge Requests that cannot merge, Jira issues assigned
 * to them and Jira comments that mention them.
 */
@Injectable()
export class AttentionCollector implements Collector<AttentionSnapshot> {
  /** Mentions per issue, reused while the issue's "updated" stamp is unchanged. */
  private readonly mentionCache = new Map<
    string,
    { updated: string; mentions: Mention[] }
  >();

  constructor(
    private readonly identity: IdentityService,
    private readonly jira: JiraClient,
    private readonly gitlab: GitlabClient,
    private readonly links: JiraLinks
  ) {}

  async collect(workspace: Workspace): Promise<Collected<AttentionSnapshot>> {
    const log = new ProblemLog();
    const projectOfRepository = new Map<string, string>();
    for (const project of workspace.projects) {
      for (const repository of project.repositories) {
        projectOfRepository.set(repository.gitlabPath, project.name);
      }
    }
    const projectForReference = (reference: string | null) =>
      reference
        ? (projectOfRepository.get(reference.split(/[!#]/)[0]!) ?? null)
        : null;

    const [gitlabItems, jiraItems] = await Promise.all([
      this.fromGitlab(log, projectForReference),
      this.fromJira(log, workspace),
    ]);
    return {
      data: { items: [...gitlabItems, ...jiraItems] },
      problems: log.problems,
      outage: log.outage,
    };
  }

  private async fromGitlab(
    log: ProblemLog,
    projectForReference: (reference: string | null) => string | null
  ): Promise<AttentionItem[]> {
    const me = await log.attempt("gitlab", "Your GitLab account", () =>
      this.gitlab.currentUser()
    );
    if (!me.ok) return [];
    const username = me.value.data.username;

    const [todos, reviews, mine] = await Promise.all([
      log.attempt("gitlab", "Your to-do list", () =>
        this.gitlab.listTodos({ perPage: 100 })
      ),
      log.attempt("gitlab", "Merge Requests waiting for your review", () =>
        this.gitlab.listMergeRequests({
          state: "opened",
          scope: "all",
          reviewerUsername: username,
          perPage: 100,
        })
      ),
      log.attempt("gitlab", "Your own Merge Requests", () =>
        this.gitlab.listMergeRequests({
          state: "opened",
          scope: "created_by_me",
          perPage: 100,
        })
      ),
    ]);

    const items: AttentionItem[] = [];
    const reviewUrls = new Set<string>();

    const fromMergeRequest = (
      mr: GitlabMergeRequest,
      kind: AttentionItem["kind"],
      detail: string | null
    ): AttentionItem => {
      const reference = mergeRequestReference(mr.web_url, mr.iid);
      return {
        key: `gitlab-${kind}:${mr.id}`,
        kind,
        scope: "personal",
        system: "gitlab",
        title: mr.title,
        detail,
        reference,
        url: mr.web_url,
        projectName: projectForReference(reference),
        // On the lead's own Merge Request the author is the lead.
        actor:
          kind === "my_merge_request"
            ? null
            : (mr.author?.name ?? mr.author?.username ?? null),
        occurredAt: toIso(mr.updated_at),
        dismissed: false,
        target: {
          type: "merge_request",
          gitlabProjectId: mr.project_id,
          iid: mr.iid,
          reference,
        },
        facts: { draft: mr.draft === true },
      };
    };

    if (reviews.ok) {
      for (const mr of reviews.value.data) {
        reviewUrls.add(mr.web_url);
        items.push(
          fromMergeRequest(
            mr,
            "review_requested",
            `${mr.source_branch} into ${mr.target_branch}${mr.draft ? " · still a draft" : ""}`
          )
        );
      }
    }

    if (mine.ok) {
      for (const mr of mine.value.data) {
        if (mr.has_conflicts) {
          items.push(
            fromMergeRequest(
              mr,
              "my_merge_request",
              `Yours, and it has conflicts with ${mr.target_branch}`
            )
          );
        }
      }
    }

    if (todos.ok) {
      for (const todo of todos.value.data) {
        if (todo.state !== "pending") continue;
        // The review list above already shows it, with more detail.
        if (
          todo.action_name === "review_requested" &&
          todo.target_url &&
          reviewUrls.has(todo.target_url)
        ) {
          continue;
        }
        items.push(this.fromTodo(todo, projectForReference));
      }
    }
    return items;
  }

  private fromTodo(
    todo: GitlabTodo,
    projectForReference: (reference: string | null) => string | null
  ): AttentionItem {
    const isMention =
      todo.action_name === "mentioned" ||
      todo.action_name === "directly_addressed";
    const path = todo.project?.path_with_namespace ?? null;
    const iid = todo.target?.iid ?? null;
    const isMergeRequest = todo.target_type === "MergeRequest";
    const reference =
      path && iid ? `${path}${isMergeRequest ? "!" : "#"}${iid}` : path;
    const target: ActionTarget | null =
      isMergeRequest && todo.project && iid && reference
        ? {
            type: "merge_request",
            gitlabProjectId: todo.project.id,
            iid,
            reference,
          }
        : null;
    const body = todo.body ? excerpt(todo.body) : null;
    return {
      key: `gitlab-todo:${todo.id}`,
      kind: isMention
        ? "mention"
        : todo.action_name === "review_requested"
          ? "review_requested"
          : "todo",
      scope: "personal",
      system: "gitlab",
      title: todo.target?.title ?? body ?? "GitLab to-do",
      detail: isMention
        ? body
        : (TODO_LABELS[todo.action_name] ??
          todo.action_name.replace(/_/g, " ")),
      reference,
      url: todo.target_url ?? null,
      projectName: projectForReference(reference),
      actor: todo.author?.name ?? todo.author?.username ?? null,
      occurredAt: toIso(todo.created_at),
      dismissed: false,
      target,
      facts: { todoAction: todo.action_name },
    };
  }

  private async fromJira(
    log: ProblemLog,
    workspace: Workspace
  ): Promise<AttentionItem[]> {
    const identity = await this.identity.get();
    if (identity.jira.status !== "ok") {
      // Asking again records the reason once, in the usual form.
      await log.attempt("jira", "Your Jira account", () => this.jira.myself());
      return [];
    }
    const { username, externalId } = identity.jira;

    const projectOfKey = new Map<string, string>();
    for (const project of workspace.projects) {
      for (const source of project.jiraSources) {
        if (source.kind === "PROJECT") {
          projectOfKey.set(source.externalId.toUpperCase(), project.name);
        }
      }
    }
    const projectFor = (issueKey: string) =>
      projectOfKey.get(issueKey.split("-")[0]!.toUpperCase()) ?? null;

    const [assigned, candidates] = await Promise.all([
      log.attempt("jira", "Issues assigned to you", () =>
        this.jira.searchAllIssues({
          jql: "assignee = currentUser() AND statusCategory != Done ORDER BY updated DESC",
          limit: 100,
        })
      ),
      log.attempt("jira", "Comments that mention you", () =>
        // Jira Server has no mention search: text search finds candidate
        // issues, and their comments confirm a real mention.
        this.jira.searchIssues({
          jql: `comment ~ "${username.replace(/"/g, '\\"')}" AND updated >= -${MENTION_DAYS}d ORDER BY updated DESC`,
          maxResults: 25,
          fields: ["summary", "updated"],
        })
      ),
    ]);

    const items: AttentionItem[] = [];

    if (assigned.ok) {
      for (const issue of assigned.value.issues) {
        const { fields } = issue;
        items.push({
          key: `jira-assigned:${issue.key}`,
          kind: "assigned_issue",
          scope: "personal",
          system: "jira",
          title: fields.summary ?? issue.key,
          detail: [
            fields.issuetype?.name,
            fields.status?.name,
            fields.priority?.name ? `${fields.priority.name} priority` : null,
            fields.duedate ? `due ${fields.duedate}` : null,
          ]
            .filter(Boolean)
            .join(" · "),
          reference: issue.key,
          url: this.links.issue(issue.key),
          projectName: projectFor(issue.key),
          actor: null,
          occurredAt: toIso(fields.updated),
          dismissed: false,
          target: { type: "jira_issue", issueKey: issue.key },
          facts: {
            jiraPriority: fields.priority?.name,
            dueDate: fields.duedate ?? undefined,
          },
        });
      }
    }

    if (candidates.ok) {
      const markers = [`[~${username}]`, `[~${externalId}]`];
      const mine = new Set([username, externalId]);
      const since = Date.now() - MENTION_DAYS * 86_400_000;
      const perIssue = await mapLimit(
        candidates.value.data.issues,
        3,
        async (issue) => {
          const updated = issue.fields.updated ?? "";
          const cached = this.mentionCache.get(issue.key);
          if (cached && cached.updated === updated) {
            return { issue, mentions: cached.mentions };
          }
          const comments = await log.attempt(
            "jira",
            `Comments of ${issue.key}`,
            () => this.jira.listComments(issue.key, { maxResults: 50 })
          );
          if (!comments.ok) return { issue, mentions: [] };

          const isMine = (author: (typeof list)[number]["author"]) =>
            Boolean(
              author &&
              ((author.name && mine.has(author.name)) ||
                (author.key && mine.has(author.key)))
            );
          const list = comments.value.data.comments;
          // A comment of your own after a mention counts as having answered it.
          const lastOwn = Math.max(
            0,
            ...list
              .filter((comment) => isMine(comment.author))
              .map((comment) => Date.parse(comment.created))
          );
          const mentions: Mention[] = list
            .filter(
              (comment) =>
                !isMine(comment.author) &&
                markers.some((marker) => comment.body.includes(marker)) &&
                Date.parse(comment.created) > Math.max(since, lastOwn)
            )
            .map((comment) => ({
              key: `jira-mention:${issue.key}:${comment.id}`,
              detail: excerpt(
                markers.reduce(
                  (body, marker) => body.split(marker).join("@you"),
                  comment.body
                )
              ),
              actor:
                comment.author?.displayName ?? comment.author?.name ?? null,
              occurredAt: toIso(comment.created),
            }));
          this.mentionCache.set(issue.key, { updated, mentions });
          return { issue, mentions };
        }
      );
      for (const { issue, mentions } of perIssue) {
        for (const mention of mentions) {
          items.push({
            ...mention,
            kind: "mention",
            scope: "personal",
            system: "jira",
            title: issue.fields.summary ?? issue.key,
            reference: issue.key,
            url: this.links.issue(issue.key),
            projectName: projectFor(issue.key),
            dismissed: false,
            target: { type: "jira_issue", issueKey: issue.key },
          });
        }
      }
    }
    return items;
  }
}
