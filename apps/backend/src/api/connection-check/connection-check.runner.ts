import type {
  CheckStatus,
  CheckSystem,
  ConnectionCheckResult,
  IntegrationFailureKind,
  IntegrationMode,
} from "@teamwise/contracts";

import type { GitlabClient } from "../../integrations/gitlab/gitlab.client";
import { readVulnerabilities } from "../../integrations/gitlab/vulnerability-reader";
import { IntegrationError } from "../../integrations/http/integration-error";
import type { IntegrationResponse } from "../../integrations/http/integration-http";
import type { JiraClient } from "../../integrations/jira/jira.client";
import type { LlmClient } from "../../integrations/llm/llm.client";
import { hintFor } from "./check-hints";

type Subject = NonNullable<ConnectionCheckResult["subject"]>;

/** The configured things whose reachability is checked one by one. */
export type CheckTargets = {
  jiraSources: Array<{
    id: string;
    kind: "PROJECT" | "BOARD";
    externalId: string;
    name: string;
    projectName: string;
  }>;
  repositories: Array<{
    id: string;
    name: string;
    gitlabPath: string;
    gitlabProjectId: number | null;
    coverageBranch: string;
    projectName: string;
    environments: Array<{ name: string; branch: string }>;
    promotionPaths: Array<{
      source: { name: string; branch: string };
      target: { name: string; branch: string };
    }>;
  }>;
};

export type CheckRunnerDeps = {
  mode: IntegrationMode;
  jira: JiraClient;
  gitlab: GitlabClient;
  llm: LlmClient;
  llmDefaultModel: string | null;
  /** Each resolves when the store answers and rejects when it does not. */
  probes: { database: () => Promise<void>; redis: () => Promise<void> };
};

/** What a check found when the call itself worked. */
type Outcome = {
  status?: "pass" | "warn";
  summary: string;
  detail?: string | null;
  hint?: string | null;
  /** The response this is based on; supplies endpoint and HTTP status. */
  from?: Pick<IntegrationResponse<unknown>, "endpoint" | "httpStatus">;
};

type Check = {
  id: string;
  system: CheckSystem;
  label: string;
  neededFor: string;
  subject?: Subject;
  /** ID of a check that must pass (or warn) before this one is attempted. */
  requires?: string;
  /** Failure kinds that mean "not attempted" here, with the reason shown. */
  skipWhen?: Partial<Record<IntegrationFailureKind, string>>;
  run: () => Promise<Outcome>;
};

const plural = (count: number, one: string, many = `${one}s`) =>
  `${count} ${count === 1 ? one : many}`;

/**
 * Reads one real sample of every kind of data teamwise depends on and
 * reports, row by row, what answered, what failed and why. This is the
 * feasibility test for a machine that can actually reach Jira and GitLab.
 */
export class ConnectionCheckRunner {
  constructor(private readonly deps: CheckRunnerDeps) {}

  async run(targets: CheckTargets): Promise<ConnectionCheckResult[]> {
    // One system's checks run in order (later ones depend on earlier ones);
    // the systems themselves run side by side.
    const groups = await Promise.all([
      this.runSequence(this.infrastructureChecks()),
      this.runSequence(this.jiraChecks(targets)),
      this.runSequence(this.gitlabChecks(targets)),
      this.runSequence(this.llmChecks()),
    ]);
    return groups.flat();
  }

  private async runSequence(checks: Check[]): Promise<ConnectionCheckResult[]> {
    const results: ConnectionCheckResult[] = [];
    const statusById = new Map<string, CheckStatus>();
    const labelById = new Map(checks.map((check) => [check.id, check.label]));

    for (const check of checks) {
      const required = check.requires
        ? statusById.get(check.requires)
        : undefined;
      const blocked =
        check.requires !== undefined &&
        required !== "pass" &&
        required !== "warn";

      const result = blocked
        ? this.result(check, {
            status: "skipped",
            summary: `Not attempted, because "${labelById.get(check.requires!) ?? check.requires}" did not pass.`,
          })
        : await this.attempt(check);

      statusById.set(check.id, result.status);
      results.push(result);
    }
    return results;
  }

  private async attempt(check: Check): Promise<ConnectionCheckResult> {
    const startedAt = Date.now();
    try {
      const outcome = await check.run();
      return this.result(check, {
        status: outcome.status ?? "pass",
        summary: outcome.summary,
        detail: outcome.detail ?? null,
        hint: outcome.hint ?? null,
        endpoint: outcome.from?.endpoint ?? null,
        httpStatus: outcome.from?.httpStatus ?? null,
        durationMs: Date.now() - startedAt,
      });
    } catch (error) {
      const durationMs = Date.now() - startedAt;
      if (error instanceof IntegrationError) {
        const skipReason = check.skipWhen?.[error.kind];
        return this.result(check, {
          status: skipReason ? "skipped" : "fail",
          summary: skipReason ?? error.message,
          detail: skipReason ? null : error.detail,
          hint: skipReason ? null : hintFor(check.system, error.kind),
          failureKind: error.kind,
          endpoint: error.endpoint,
          httpStatus: error.httpStatus,
          durationMs,
        });
      }
      return this.result(check, {
        status: "fail",
        summary: error instanceof Error ? error.message : String(error),
        durationMs,
      });
    }
  }

  private result(
    check: Check,
    fields: Partial<ConnectionCheckResult> &
      Pick<ConnectionCheckResult, "status" | "summary">
  ): ConnectionCheckResult {
    return {
      id: check.id,
      system: check.system,
      label: check.label,
      neededFor: check.neededFor,
      detail: null,
      hint: null,
      failureKind: null,
      endpoint: null,
      httpStatus: null,
      durationMs: 0,
      subject: check.subject ?? null,
      ...fields,
    };
  }

  // ── Infrastructure ────────────────────────────────────────────────────────

  private infrastructureChecks(): Check[] {
    const { probes } = this.deps;
    return [
      {
        id: "infrastructure.database",
        system: "infrastructure",
        label: "Database (Postgres)",
        neededFor: "Storing your settings and everything teamwise polls.",
        run: async () => {
          await probes.database();
          return { summary: "Postgres answers." };
        },
      },
      {
        id: "infrastructure.redis",
        system: "infrastructure",
        label: "Queue store (Redis)",
        neededFor: "Scheduling the background polling.",
        run: async () => {
          await probes.redis();
          return { summary: "Redis answers." };
        },
      },
    ];
  }

  // ── Jira ──────────────────────────────────────────────────────────────────

  private jiraChecks(targets: CheckTargets): Check[] {
    const { jira } = this.deps;
    const AUTH = "jira.auth";
    const SEARCH = "jira.search";
    // Filled in by the sign-in check and read by the ones that follow it.
    let me: { username: string; key: string | null } | null = null;
    // An issue to try per-issue reads on, when the search finds one.
    let sampleIssue: string | null = null;

    const checks: Check[] = [
      {
        id: AUTH,
        system: "jira",
        label: "Sign in to Jira",
        neededFor: "Everything read from Jira, and knowing which user is you.",
        run: async () => {
          const response = await jira.myself();
          me = { username: response.data.name, key: response.data.key ?? null };
          return {
            summary: `Signed in as ${response.data.displayName} (${response.data.name}).`,
            from: response,
          };
        },
      },
      {
        id: "jira.server",
        system: "jira",
        label: "Jira version",
        neededFor: "Knowing which Jira features are available.",
        requires: AUTH,
        run: async () => {
          const response = await jira.serverInfo();
          const { version, deploymentType } = response.data;
          return {
            summary: `Jira ${version}${deploymentType ? ` (${deploymentType})` : ""}.`,
            from: response,
          };
        },
      },
      {
        id: SEARCH,
        system: "jira",
        label: "Search issues with their change history",
        neededFor:
          "Issues assigned to you, sprint contents and latest changes.",
        requires: AUTH,
        run: async () => {
          const response = await jira.searchIssues({
            jql: "assignee = currentUser() ORDER BY updated DESC",
            maxResults: 1,
            withChangelog: true,
          });
          const sample = response.data.issues[0];
          sampleIssue = sample?.key ?? null;
          const summary = `Search works: ${plural(response.data.total, "issue")} assigned to you.`;
          if (sample && !sample.changelog) {
            return {
              status: "warn",
              summary,
              detail: `Issue ${sample.key} came back without its change history.`,
              hint: 'The "latest changes" view needs the changelog. Check with a Jira administrator whether expand=changelog is restricted.',
              from: response,
            };
          }
          return { summary, from: response };
        },
      },
      {
        id: "jira.mentions",
        system: "jira",
        label: "Find comments that mention you",
        neededFor: "Jira mentions on the attention screen.",
        requires: SEARCH,
        run: async () => {
          // Jira Server has no mention search. Comment text search finds
          // candidates; the comments themselves confirm a real mention.
          const username = me!.username;
          const response = await jira.searchIssues({
            jql: `comment ~ "${username.replace(/"/g, '\\"')}" ORDER BY updated DESC`,
            maxResults: 5,
            fields: ["summary", "updated"],
          });
          const candidate = response.data.issues[0];
          if (!candidate) {
            return {
              summary:
                "Comment search works. No comment contains your username yet, so the mention format could not be confirmed.",
              from: response,
            };
          }
          const comments = await jira.listComments(candidate.key);
          const markers = [
            `[~${username}]`,
            ...(me!.key ? [`[~${me!.key}]`] : []),
          ];
          const confirmed = comments.data.comments.some((comment) =>
            markers.some((marker) => comment.body.includes(marker))
          );
          return confirmed
            ? {
                summary: `Comment search works: ${plural(response.data.total, "candidate issue")}, and ${candidate.key} holds a real mention of you.`,
                from: comments,
              }
            : {
                status: "warn",
                summary: `Comment search found ${plural(response.data.total, "candidate issue")}, but ${candidate.key} has no comment tagging you in a recognised form.`,
                detail: `Looked for ${markers.join(" or ")} in ${plural(comments.data.comments.length, "comment")}.`,
                hint: "Your Jira may store mentions differently. Open a comment that tags you through the REST API and compare.",
                from: comments,
              };
        },
      },
      {
        id: "jira.agile",
        system: "jira",
        label: "Read Jira Software boards",
        neededFor: "Sprints and the sprint view.",
        requires: AUTH,
        run: async () => {
          const response = await jira.listBoards({ maxResults: 1 });
          const total = response.data.total;
          return {
            summary:
              typeof total === "number"
                ? `Boards are readable: ${plural(total, "board")} visible to you.`
                : "Boards are readable.",
            from: response,
          };
        },
      },
      {
        id: "jira.fields",
        system: "jira",
        label: "Find the story points field",
        neededFor: "Story point totals in the sprint view.",
        requires: AUTH,
        run: async () => {
          const response = await jira.listFields();
          const custom = response.data.filter((field) => field.custom);
          const points = custom.find((field) =>
            /story point/i.test(field.name)
          );
          const flagged = custom.find((field) => /^flagged$/i.test(field.name));
          if (!points) {
            return {
              status: "warn",
              summary: `Jira lists ${plural(response.data.length, "field")}, none named "Story Points".`,
              hint: "The sprint view will count issues instead of points. If your Jira names the field differently, tell teamwise's developer its name.",
              from: response,
            };
          }
          return {
            summary: `"${points.name}" is ${points.id}${flagged ? `, and "Flagged" is ${flagged.id}` : ""}.`,
            from: response,
          };
        },
      },
      {
        id: "jira.issue-lookup",
        system: "jira",
        label: "Look issues up by key",
        neededFor:
          "Naming the Jira issues found in commits, Merge Requests and Releases.",
        requires: SEARCH,
        run: async () => {
          if (!sampleIssue) {
            return {
              summary:
                "Not confirmed: no issue is assigned to you to try it on.",
            };
          }
          const found = await jira.searchIssues({
            jql: `key in (${sampleIssue})`,
            maxResults: 2,
            fields: ["summary", "status"],
          });
          // A commit message can name an issue Jira does not have. Teamwise
          // relies on Jira naming the unknown key so it can be left out.
          const madeUp = `${sampleIssue.split("-")[0]}-99999999`;
          try {
            await jira.searchIssues({
              jql: `key in (${sampleIssue}, ${madeUp})`,
              maxResults: 2,
              fields: ["summary"],
            });
            return {
              summary: `Lookup by key works (${sampleIssue}); an unknown key is simply left out.`,
              from: found,
            };
          } catch (error) {
            if (!(error instanceof IntegrationError)) throw error;
            const named = (error.detail ?? "").includes(madeUp);
            return named
              ? {
                  summary: `Lookup by key works (${sampleIssue}); Jira names an unknown key, which teamwise then leaves out.`,
                  from: found,
                }
              : {
                  status: "warn",
                  summary: `Lookup by key works (${sampleIssue}), but an unknown key fails the whole lookup without being named.`,
                  detail: error.detail,
                  hint: "Issue names may be missing wherever a commit mentions a key Jira does not have.",
                  from: found,
                };
          }
        },
      },
      {
        id: "jira.transitions",
        system: "jira",
        label: "Read the status changes open to you on an issue",
        neededFor: "Changing an issue's status from teamwise.",
        requires: SEARCH,
        run: async () => {
          if (!sampleIssue) {
            return {
              summary:
                "Not confirmed: no issue is assigned to you to try it on.",
            };
          }
          const response = await jira.listTransitions(sampleIssue);
          const names = response.data.transitions.map((t) => t.name);
          return {
            summary:
              names.length > 0
                ? `${sampleIssue} can move to: ${names.slice(0, 6).join(", ")}${names.length > 6 ? ", …" : ""}.`
                : `${sampleIssue} has no status change open to you right now.`,
            from: response,
          };
        },
      },
    ];

    for (const source of targets.jiraSources) {
      const subject: Subject = {
        type: "jiraSource",
        id: source.id,
        name: source.name,
        projectName: source.projectName,
      };
      if (source.kind === "PROJECT") {
        checks.push({
          id: `jira.source.${source.id}`,
          system: "jira",
          label: `Jira project ${source.externalId}`,
          neededFor: "This Project's issues and Jira versions.",
          subject,
          requires: AUTH,
          run: async () => {
            const project = await jira.getProject(source.externalId);
            const versions = await jira.listVersions(source.externalId);
            return {
              summary: `"${project.data.name}" is readable, with ${plural(versions.data.length, "version")}.`,
              from: versions,
            };
          },
        });
      } else {
        checks.push({
          id: `jira.source.${source.id}`,
          system: "jira",
          label: `Jira board ${source.externalId}`,
          neededFor: "This Project's sprints.",
          subject,
          requires: AUTH,
          run: async () => {
            const board = await jira.getBoard(source.externalId);
            if (board.data.type !== "scrum") {
              return {
                status: "warn",
                summary: `"${board.data.name}" is a ${board.data.type} board, which has no sprints.`,
                hint: "The sprint view needs a scrum board. Issues on this board are still readable.",
                from: board,
              };
            }
            const sprints = await jira.listSprints(source.externalId);
            const active = sprints.data.values.find(
              (s) => s.state === "active"
            );
            return {
              summary: `"${board.data.name}" is readable: ${plural(sprints.data.values.length, "sprint")}${active ? `, active: ${active.name}` : ", none active"}.`,
              from: sprints,
            };
          },
        });
      }
    }
    for (const source of targets.jiraSources) {
      checks.push({
        id: `jira.source.${source.id}.work`,
        system: "jira",
        label: `${source.kind === "PROJECT" ? "Jira project" : "Jira board"} ${source.externalId}: current work`,
        neededFor: "The sprint view and each Member's workload.",
        subject: {
          type: "jiraSource",
          id: source.id,
          name: source.name,
          projectName: source.projectName,
        },
        requires: `jira.source.${source.id}`,
        run: async () => {
          const boards =
            source.kind === "BOARD"
              ? [(await jira.getBoard(source.externalId)).data]
              : (await jira.listBoards({ projectKeyOrId: source.externalId }))
                  .data.values;
          const scrum = boards.find((board) => board.type === "scrum");
          if (scrum) {
            const sprints = await jira.listSprints(scrum.id, {
              state: "active",
            });
            const active = sprints.data.values[0];
            if (!active) {
              return {
                summary: `Board "${scrum.name}" has no active sprint right now.`,
                from: sprints,
              };
            }
            const issues = await jira.searchIssues({
              jql: `sprint = ${active.id}`,
              maxResults: 1,
              withChangelog: true,
            });
            return {
              summary: `${active.name} holds ${plural(issues.data.total, "issue")}, readable with their change history.`,
              from: issues,
            };
          }
          const board = boards[0];
          if (board) {
            const issues = await jira.listBoardIssues(board.id, {
              jql: "statusCategory != Done",
              maxResults: 1,
            });
            return {
              summary: `Board "${board.name}" has no sprints; its ${plural(issues.data.total, "open issue")} will be shown instead.`,
              from: issues,
            };
          }
          const issues = await jira.searchIssues({
            jql: `project = "${source.externalId}" AND statusCategory != Done`,
            maxResults: 1,
          });
          return {
            summary: `No board found for this project; its ${plural(issues.data.total, "open issue")} will be shown instead.`,
            from: issues,
          };
        },
      });
    }
    return checks;
  }

  // ── GitLab ────────────────────────────────────────────────────────────────

  private gitlabChecks(targets: CheckTargets): Check[] {
    const { gitlab } = this.deps;
    const AUTH = "gitlab.auth";
    let username: string | null = null;

    const checks: Check[] = [
      {
        id: AUTH,
        system: "gitlab",
        label: "Sign in to GitLab",
        neededFor:
          "Everything read from GitLab, and knowing which user is you.",
        run: async () => {
          const response = await gitlab.currentUser();
          username = response.data.username;
          return {
            summary: `Signed in as ${response.data.name} (@${response.data.username}).`,
            from: response,
          };
        },
      },
      {
        id: "gitlab.version",
        system: "gitlab",
        label: "GitLab version and edition",
        neededFor: "Knowing which GitLab features are available.",
        requires: AUTH,
        run: async () => {
          const response = await gitlab.metadata();
          const { version, enterprise, plan } = response.data;
          const edition =
            enterprise === true
              ? "Enterprise Edition"
              : enterprise === false
                ? "Community Edition"
                : "edition not reported";
          return {
            summary: `GitLab ${version}, ${edition}${plan ? `, ${plan} tier` : ""}.`,
            detail: plan
              ? null
              : "This version does not report its licence tier here. The vulnerability checks below show whether Ultimate features answer.",
            from: response,
          };
        },
      },
      {
        id: "gitlab.todos",
        system: "gitlab",
        label: "Read your GitLab to-do list",
        neededFor:
          "GitLab mentions and review requests on the attention screen.",
        requires: AUTH,
        run: async () => {
          const response = await gitlab.listTodos({ perPage: 20 });
          const count = response.data.length;
          return {
            summary: `To-do list is readable: ${count === 20 ? "20 or more" : count} pending.`,
            from: response,
          };
        },
      },
      {
        id: "gitlab.reviews",
        system: "gitlab",
        label: "Find Merge Requests awaiting your review",
        neededFor:
          "Merge Requests awaiting your review on the attention screen.",
        requires: AUTH,
        run: async () => {
          const response = await gitlab.listMergeRequests({
            state: "opened",
            scope: "all",
            reviewerUsername: username!,
            perPage: 20,
          });
          const count = response.data.length;
          return {
            summary: `Merge Request search works: ${count === 20 ? "20 or more" : count} open with you as reviewer.`,
            from: response,
          };
        },
      },
      {
        id: "gitlab.events",
        system: "gitlab",
        label: "Read your recent GitLab activity",
        neededFor: 'The "latest changes" view.',
        requires: AUTH,
        run: async () => {
          const response = await gitlab.listEvents({ perPage: 5 });
          return {
            summary: `Activity feed is readable (${plural(response.data.length, "recent event")} sampled).`,
            from: response,
          };
        },
      },
      {
        id: "gitlab.token",
        system: "gitlab",
        label: "What the GitLab token may do",
        neededFor: "Approving and commenting on Merge Requests from teamwise.",
        requires: AUTH,
        skipWhen: {
          not_found:
            "This GitLab version does not let a token describe itself, so its scopes could not be read.",
        },
        run: async () => {
          const response = await gitlab.tokenSelf();
          const { scopes, expires_at: expiresAt } = response.data;
          const daysLeft = expiresAt
            ? Math.floor((Date.parse(expiresAt) - Date.now()) / 86_400_000)
            : null;
          const expiry =
            daysLeft === null
              ? ""
              : ` It expires in ${plural(Math.max(daysLeft, 0), "day")}.`;
          if (!scopes.includes("api")) {
            return {
              status: "warn",
              summary: `Scopes: ${scopes.join(", ")}. Reading works; writing does not.${expiry}`,
              hint: "Approving and commenting from teamwise need the token's api scope. Everything else works with read_api and read_user. Create a token with api if you want those two actions.",
              from: response,
            };
          }
          if (daysLeft !== null && daysLeft < 14) {
            return {
              status: "warn",
              summary: `Scopes: ${scopes.join(", ")}.${expiry}`,
              hint: "Create a new token soon and put it in .env.",
              from: response,
            };
          }
          return {
            summary: `Scopes: ${scopes.join(", ")}.${expiry}`,
            from: response,
          };
        },
      },
    ];

    for (const repository of targets.repositories) {
      const subject: Subject = {
        type: "repository",
        id: repository.id,
        name: repository.name,
        projectName: repository.projectName,
      };
      const ref = repository.gitlabProjectId ?? repository.gitlabPath;
      const base = `gitlab.repository.${repository.id}`;
      const PROJECT = `${base}.project`;
      const common = { system: "gitlab" as const, subject };

      checks.push({
        ...common,
        id: PROJECT,
        label: `Repository ${repository.gitlabPath}`,
        neededFor: "Everything about this Repository.",
        requires: AUTH,
        run: async () => {
          const response = await gitlab.getProject(ref);
          return {
            summary: `"${response.data.path_with_namespace}" is readable (default branch: ${response.data.default_branch ?? "none"}).`,
            from: response,
          };
        },
      });

      checks.push({
        ...common,
        id: `${base}.environments`,
        label: `${repository.name}: Environment branches`,
        neededFor: "The Environments view.",
        requires: PROJECT,
        run: async () => {
          if (repository.environments.length === 0) {
            return {
              status: "warn",
              summary: "No Environments are set up for this Repository yet.",
              hint: "Add them under Settings > Projects.",
            };
          }
          const missing: string[] = [];
          for (const environment of repository.environments) {
            try {
              await gitlab.getBranch(ref, environment.branch);
            } catch (error) {
              if (
                error instanceof IntegrationError &&
                error.kind === "not_found"
              ) {
                missing.push(
                  `${environment.name} (branch "${environment.branch}")`
                );
              } else {
                throw error;
              }
            }
          }
          const total = repository.environments.length;
          if (missing.length > 0) {
            return {
              status: "warn",
              summary: `${total - missing.length} of ${plural(total, "Environment branch", "Environment branches")} exist.`,
              detail: `Not found: ${missing.join(", ")}.`,
              hint: "Correct the branch names under Settings > Projects, or remove Environments this Repository does not have.",
            };
          }
          return {
            summary: `All ${plural(total, "Environment branch", "Environment branches")} exist.`,
          };
        },
      });

      checks.push({
        ...common,
        id: `${base}.gaps`,
        label: `${repository.name}: compare Promotion Paths`,
        neededFor: "Gaps between Environments.",
        requires: PROJECT,
        run: async () => {
          if (repository.promotionPaths.length === 0) {
            return {
              status: "warn",
              summary: "No Promotion Paths are set up for this Repository yet.",
              hint: "Add them under Settings > Projects.",
            };
          }
          const lines: string[] = [];
          const broken: string[] = [];
          let last: IntegrationResponse<unknown> | undefined;
          for (const path of repository.promotionPaths) {
            const name = `${path.source.name} → ${path.target.name}`;
            try {
              // Commits in the source that the target does not have yet.
              const response = await gitlab.compare(
                ref,
                path.target.branch,
                path.source.branch
              );
              last = response;
              lines.push(
                `${name}: ${plural(response.data.commits.length, "commit")} waiting`
              );
            } catch (error) {
              if (
                error instanceof IntegrationError &&
                error.kind === "not_found"
              ) {
                broken.push(name);
              } else {
                throw error;
              }
            }
          }
          const total = repository.promotionPaths.length;
          if (broken.length > 0) {
            return {
              status: "warn",
              summary: `${total - broken.length} of ${plural(total, "Promotion Path")} could be compared.`,
              detail: [
                `Could not compare: ${broken.join(", ")} (a branch is missing).`,
                ...lines,
              ].join(" "),
              hint: "Correct the branch names under Settings > Projects.",
              from: last,
            };
          }
          return {
            summary: `All ${plural(total, "Promotion Path")} compared.`,
            detail: `${lines.join("; ")}.`,
            from: last,
          };
        },
      });

      checks.push({
        ...common,
        id: `${base}.coverage`,
        label: `${repository.name}: pipeline and coverage on ${repository.coverageBranch}`,
        neededFor: "Pipeline results and test coverage.",
        requires: PROJECT,
        run: async () => {
          const list = await gitlab.listPipelines(ref, {
            ref: repository.coverageBranch,
            perPage: 1,
          });
          const latest = list.data[0];
          if (!latest) {
            return {
              status: "warn",
              summary: `No pipeline has run on "${repository.coverageBranch}".`,
              hint: "Check the coverage branch under Settings > Projects.",
              from: list,
            };
          }
          const pipeline = await gitlab.getPipeline(ref, latest.id);
          const coverage = pipeline.data.coverage;
          if (coverage === null || coverage === undefined) {
            return {
              status: "warn",
              summary: `Latest pipeline on "${repository.coverageBranch}" is ${pipeline.data.status}, but it reports no coverage figure.`,
              hint: 'GitLab only records coverage when a CI job sets the `coverage:` keyword. Until then this Repository shows as "not reported".',
              from: pipeline,
            };
          }
          return {
            summary: `Latest pipeline on "${repository.coverageBranch}" is ${pipeline.data.status}, coverage ${coverage}%.`,
            from: pipeline,
          };
        },
      });

      checks.push({
        ...common,
        id: `${base}.releases`,
        label: `${repository.name}: tags`,
        neededFor: "Releases.",
        requires: PROJECT,
        run: async () => {
          const response = await gitlab.listTags(ref, { perPage: 20 });
          const [newest, previous] = response.data;
          if (!newest) {
            return {
              summary: "Tags are readable. This Repository has none yet.",
              from: response,
            };
          }
          const summary = `Tags are readable: ${response.data.length === 20 ? "20 or more" : response.data.length}, newest "${newest.name}"`;
          if (!previous) return { summary: `${summary}.`, from: response };
          // What a Release contained is the commits since the tag before it.
          const between = await gitlab.compare(ref, previous.name, newest.name);
          return {
            summary: `${summary}, which holds ${plural(between.data.commits.length, "commit")} since "${previous.name}".`,
            from: between,
          };
        },
      });

      checks.push({
        ...common,
        id: `${base}.vulnerabilities`,
        label: `${repository.name}: vulnerability report`,
        neededFor: "Vulnerabilities per Package.",
        requires: PROJECT,
        run: async () => {
          const reading = await readVulnerabilities(gitlab, {
            fullPath: repository.gitlabPath,
            projectRef: ref,
            maxPages: 1,
          });
          const count = reading.items.length;
          const withFile = reading.items.filter((item) => item.file).length;
          const found = `${reading.truncated ? `${count} or more` : count} found${count > 0 ? `, ${withFile} with a manifest file` : ""}`;
          if (reading.source === "graphql") {
            return {
              summary: `Vulnerability report is readable: ${found}.`,
              detail:
                count === 0
                  ? "None found. Either the Repository is clean or dependency scanning does not run in its pipelines."
                  : null,
            };
          }
          return {
            status: "warn",
            summary:
              reading.source === "graphql_basic"
                ? `Vulnerability report is readable with the basic query only: ${found}.`
                : `Vulnerabilities are readable through the older REST endpoint only: ${found}.`,
            detail: reading.notes.join(" "),
            hint:
              reading.source === "graphql_basic"
                ? "Findings are grouped by Package, but the dependency names and links are missing. Keep this row: the full query needs adjusting for your GitLab version."
                : "Without GraphQL teamwise cannot tell which Package a finding belongs to, and GitLab is retiring this endpoint. Keep this row: the query needs adjusting for your GitLab version.",
          };
        },
      });

      checks.push({
        ...common,
        id: `${base}.merge-requests`,
        label: `${repository.name}: Merge Requests`,
        neededFor:
          "The Merge Request list, stale ones, promotions on the timeline and AI summaries.",
        requires: PROJECT,
        run: async () => {
          const open = await gitlab.listProjectMergeRequests(ref, {
            state: "opened",
            perPage: 20,
          });
          const merged = await gitlab.listProjectMergeRequests(ref, {
            state: "merged",
            updatedAfter: new Date(Date.now() - 60 * 86_400_000).toISOString(),
            perPage: 20,
          });
          const count = (list: unknown[]) =>
            list.length === 20 ? "20 or more" : String(list.length);
          const summary = `${count(open.data)} open, ${count(merged.data)} merged in the last 60 days`;
          const sample = open.data[0] ?? merged.data[0];
          if (!sample) return { summary: `${summary}.`, from: merged };
          const diffs = await gitlab.listMergeRequestDiffs(ref, sample.iid, {
            perPage: 5,
          });
          const approvals = await gitlab.getMergeRequestApprovals(
            ref,
            sample.iid
          );
          return {
            summary: `${summary}. !${sample.iid} was read in full: its changed files and its ${plural(approvals.data.approved_by?.length ?? 0, "approval")}.`,
            from: diffs,
          };
        },
      });
    }

    return checks;
  }

  // ── LLM gateway ───────────────────────────────────────────────────────────

  private llmChecks(): Check[] {
    const { llm, llmDefaultModel } = this.deps;
    // Set by the first check: the chosen model, or the first one on offer.
    let model: string | null = null;
    return [
      {
        id: "llm.models",
        system: "llm",
        label: "List the LLM gateway's models",
        neededFor: "The AI features and the model switcher.",
        skipWhen: {
          not_configured:
            "AI is off: LLM_BASE_URL or LLM_API_KEY is blank in .env.",
        },
        run: async () => {
          const response = await llm.listModels();
          const ids = response.data.data.map((model) => model.id);
          const shown =
            ids.slice(0, 6).join(", ") + (ids.length > 6 ? ", …" : "");
          if (ids.length === 0) {
            return {
              status: "warn",
              summary: "The gateway answers but lists no models.",
              from: response,
            };
          }
          if (llmDefaultModel && !ids.includes(llmDefaultModel)) {
            model = ids[0]!;
            return {
              status: "warn",
              summary: `${plural(ids.length, "model")} available (${shown}), but the chosen model "${llmDefaultModel}" is not one of them.`,
              hint: "Choose one of the listed models under Settings > AI, or set LLM_DEFAULT_MODEL in .env.",
              from: response,
            };
          }
          model = llmDefaultModel ?? ids[0]!;
          return {
            summary: `${plural(ids.length, "model")} available: ${shown}.`,
            from: response,
          };
        },
      },
      {
        id: "llm.chat",
        system: "llm",
        label: "Ask the model a question",
        neededFor: "Briefings, Merge Request summaries and sprint risk notes.",
        requires: "llm.models",
        run: async () => {
          const response = await llm.chat({
            model: model!,
            messages: [
              { role: "user", content: "Reply with the single word: ready" },
            ],
            maxTokens: 50,
          });
          const reply = response.data.choices[0]!.message.content?.trim();
          if (!reply) {
            return {
              status: "warn",
              summary: `${model} answered with no text.`,
              hint: "Try another model under Settings > AI.",
              from: response,
            };
          }
          return {
            summary: `${model} answered: "${reply.slice(0, 80)}${reply.length > 80 ? "…" : ""}"`,
            from: response,
          };
        },
      },
      {
        id: "llm.tools",
        system: "llm",
        label: "Let the model call a tool",
        neededFor:
          "Plain-language questions that look data up before answering.",
        requires: "llm.chat",
        run: async () => {
          const response = await llm.chat({
            model: model!,
            messages: [
              {
                role: "user",
                content:
                  "How many Merge Requests are open? Use the tool to find out.",
              },
            ],
            tools: [
              {
                type: "function",
                function: {
                  name: "count_open_merge_requests",
                  description: "Returns the number of open Merge Requests.",
                  parameters: { type: "object", properties: {} },
                },
              },
            ],
            maxTokens: 200,
          });
          const calls = response.data.choices[0]!.message.tool_calls ?? [];
          if (calls.length === 0) {
            return {
              status: "warn",
              summary: `${model} answered without calling the tool it was offered.`,
              hint: "Questions will still be answered, from a summary teamwise sends along, but the model cannot look further details up. Another model may support tools.",
              from: response,
            };
          }
          return {
            summary: `${model} asked to call ${calls[0]!.function.name}, as intended.`,
            from: response,
          };
        },
      },
    ];
  }
}
