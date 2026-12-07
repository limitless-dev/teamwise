import {
  MAX_CLOSED_SPRINTS,
  RESOLVED_WEEKS,
  type CheckStatus,
  type CheckSystem,
  type ConnectionCheckResult,
  type Exclusion,
  type IntegrationFailureKind,
  type IntegrationMode,
} from "@teamwise/contracts";

import { toIso } from "../../collect/helpers";
import { inBoardOrder, pickCustomFields } from "../../collect/jira-fields";
import {
  readSquashedMerges,
  withoutSquashed,
} from "../../collect/squashed-merges";
import type { RepositoryClones } from "../../integrations/git/repository-clones";
import type { GitlabClient } from "../../integrations/gitlab/gitlab.client";
import type { GitlabProject } from "../../integrations/gitlab/gitlab.schemas";
import { readVulnerabilities } from "../../integrations/gitlab/vulnerability-reader";
import { IntegrationError } from "../../integrations/http/integration-error";
import type { IntegrationResponse } from "../../integrations/http/integration-http";
import type { JiraClient } from "../../integrations/jira/jira.client";
import {
  JIRA_PAST_FIELDS,
  JIRA_WORK_FIELDS,
  jiraAvatarUrl,
} from "../../integrations/jira/jira.schemas";
import type { LlmClient } from "../../integrations/llm/llm.client";
import { ASSUMED_WINDOW_TOKENS, reportedWindow } from "../ai/context-window";
import { finishedIn } from "../dashboards/workload";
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
    /** What the lead took it out of; its rows for those are left out. */
    excluded?: Exclusion[];
    environments: Array<{ name: string; branch: string }>;
    deploymentPaths: Array<{
      source: { name: string; branch: string };
      target: { name: string; branch: string };
    }>;
  }>;
};

/** A Jira Source or Repository that Jira or GitLab answered for. */
export type ConfirmedTarget =
  | { type: "jiraSource"; id: string; name: string }
  | { type: "repository"; id: string; project: GitlabProject };

export type CheckRunnerDeps = {
  mode: IntegrationMode;
  jira: JiraClient;
  gitlab: GitlabClient;
  /** Teamwise's own clones of the Repositories (ADR 0003). */
  clones: RepositoryClones;
  llm: LlmClient;
  llmDefaultModel: string | null;
  /** The QA field the .env names, when it names one. */
  jiraQaField?: string | null;
  /** Each resolves when the store answers and rejects when it does not. */
  probes: { database: () => Promise<void>; redis: () => Promise<void> };
  /**
   * Told of each Jira Source and Repository the moment it is read, so one
   * saved while it could not be confirmed stops being "not confirmed".
   */
  onConfirmed: (target: ConfirmedTarget) => void;
};

/** What a check found when the call itself worked. */
type Outcome = {
  status?: "pass" | "warn";
  summary: string;
  detail?: string | null;
  hint?: string | null;
  /** The response (or refusal) this is based on. */
  from?: { endpoint: string | null; httpStatus: number | null };
};

/** Room for the one-word answers the check asks a model for, thinking included. */
const CHECK_ANSWER_TOKENS = 2_000;

const AVATARS_NEEDED_FOR =
  "Showing people's faces instead of their initials. Nothing else depends on it.";

/**
 * Reads the token owner's own avatar. Avatars are a nicety, so whatever goes
 * wrong is a warning that says initials are shown, never a failure.
 */
async function avatarOutcome(
  client: Pick<JiraClient | GitlabClient, "avatarPath" | "readAvatar">,
  system: "Jira" | "GitLab",
  baseUrlName: string,
  url: string | null
): Promise<Outcome> {
  const fallback = "Initials are shown instead.";
  if (!url) {
    return {
      summary: `${system} has no avatar of your own to try this on. ${fallback}`,
    };
  }
  const path = client.avatarPath(url);
  if (!path) {
    let host = "another address";
    try {
      host = new URL(url).host;
    } catch {
      // Not an address at all; the wording above already fits.
    }
    return {
      status: "warn",
      summary: `${system} keeps your avatar at ${host}, which teamwise does not read. ${fallback}`,
      hint: `Teamwise reads avatars only from the ${baseUrlName} address, so the token is never sent anywhere else. If ${host} is the same ${system} under another name, set ${baseUrlName} to that address.`,
    };
  }
  try {
    const response = await client.readAvatar(path);
    const { contentType, bytes } = response.data;
    return {
      summary: `Your avatar is readable (${contentType}, ${Math.max(1, Math.round(bytes.byteLength / 1024))} KB).`,
      from: response,
    };
  } catch (error) {
    if (!(error instanceof IntegrationError)) throw error;
    return {
      status: "warn",
      summary: `${error.message} ${fallback}`,
      detail: error.detail,
      hint: `${system} gave an address for your avatar but did not hand the avatar over to the token. Keep this row: the details say what it answered.`,
      from: { endpoint: error.endpoint, httpStatus: error.httpStatus },
    };
  }
}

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
    const { jira, onConfirmed } = this.deps;
    const AUTH = "jira.auth";
    const SEARCH = "jira.search";
    // Filled in by the sign-in check and read by the ones that follow it.
    let me: {
      username: string;
      key: string | null;
      avatarUrl: string | null;
    } | null = null;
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
          me = {
            username: response.data.name,
            key: response.data.key ?? null,
            avatarUrl: jiraAvatarUrl(response.data),
          };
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
        id: "jira.people",
        system: "jira",
        label: "Search people in Jira",
        neededFor:
          "Picking a Member from Jira instead of typing their username.",
        requires: AUTH,
        run: async () => {
          const response = await jira.searchUsers({
            query: me!.username,
            maxResults: 10,
          });
          const found = response.data.some(
            (user) => user.name.toLowerCase() === me!.username.toLowerCase()
          );
          return found
            ? {
                summary: "People search works: it finds you by your username.",
                from: response,
              }
            : {
                status: "warn",
                summary: `People search answered with ${plural(response.data.length, "person", "people")}, and you are not among them.`,
                hint: "Your Jira may not let you browse users, or may match differently. A Member can still be added by typing their username.",
                from: response,
              };
        },
      },
      {
        id: "jira.avatar",
        system: "jira",
        label: "Read an avatar from Jira",
        neededFor: AVATARS_NEEDED_FOR,
        requires: AUTH,
        run: () => avatarOutcome(jira, "Jira", "JIRA_BASE_URL", me!.avatarUrl),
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
        id: "jira.qa-field",
        system: "jira",
        label: "Find the QA field",
        neededFor:
          "Showing who tests each issue, and giving an issue its QA from teamwise.",
        requires: AUTH,
        run: async () => {
          const response = await jira.listFields();
          const wanted = this.deps.jiraQaField ?? null;
          const { qa } = pickCustomFields(response.data, wanted);
          if (!qa) {
            const none = `None of Jira's ${plural(response.data.length, "field")} is a user field named Tester Assignee, QA or similar`;
            return {
              status: "warn",
              summary: wanted
                ? `${none}, and none is the "${wanted}" that JIRA_QA_FIELD names.`
                : `${none}.`,
              hint: "Issues will show their assignee only. If your Jira has such a field under another name, put its name or ID in JIRA_QA_FIELD in the .env file.",
              from: response,
            };
          }
          const named = wanted?.trim().toLowerCase();
          const passedOver =
            named &&
            named !== qa.id.toLowerCase() &&
            named !== qa.name.toLowerCase();
          return {
            summary: `"${qa.name}" is ${qa.id}${qa.many ? ", and holds several people; teamwise shows and sets the first" : ""}.${passedOver ? ` JIRA_QA_FIELD names "${wanted}", which is only used when no field is recognised by its name.` : ""}`,
            from: response,
          };
        },
      },
      {
        id: "jira.issue-structure",
        system: "jira",
        label: "Read an issue's Sub-tasks and links",
        neededFor: "Showing a story's Sub-tasks and linked issues under it.",
        requires: SEARCH,
        run: async () => {
          const subtasks = await jira.searchIssues({
            jql: "issuetype in subTaskIssueTypes() ORDER BY updated DESC",
            maxResults: 1,
            fields: JIRA_WORK_FIELDS,
          });
          const subtask = subtasks.data.issues[0];
          if (!subtask) {
            return {
              summary:
                "Not confirmed: Jira shows you no Sub-task to try it on.",
              from: subtasks,
            };
          }
          const parentKey = subtask.fields.parent?.key;
          if (!parentKey) {
            return {
              status: "warn",
              summary: `${subtask.key} is a Sub-task, but Jira did not name its parent.`,
              hint: 'Sub-tasks will show as issues of their own. Tell teamwise\'s developer what GET /rest/api/2/search answers for the field "parent".',
              from: subtasks,
            };
          }
          const parents = await jira.searchIssues({
            jql: `key in (${parentKey})`,
            maxResults: 1,
            fields: JIRA_WORK_FIELDS,
          });
          const parent = parents.data.issues[0]?.fields;
          const listed = (parent?.subtasks ?? []).some(
            (child) => child.key === subtask.key
          );
          // Some Jira versions leave both lists empty in a search answer.
          return {
            status: listed && parent?.issuelinks ? "pass" : "warn",
            summary: `${subtask.key} names its parent ${parentKey}; ${parentKey} ${listed ? `lists its ${plural(parent?.subtasks?.length ?? 0, "Sub-task")}` : "does not list its Sub-tasks"} and ${parent?.issuelinks ? plural(parent.issuelinks.length, "link") : "no field for its links"}.`,
            hint:
              listed && parent?.issuelinks
                ? null
                : "A sprint's Sub-tasks are still found through their parent. A Backlog's Sub-tasks, and linked issues, may not show.",
            from: parents,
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
            onConfirmed({
              type: "jiraSource",
              id: source.id,
              name: project.data.name,
            });
            const versions = await jira.listVersions(source.externalId);
            return {
              summary: `"${project.data.name}" is readable, with ${plural(versions.data.length, "version")}.`,
              from: versions,
            };
          },
        });
        checks.push({
          id: `jira.source.${source.id}.create`,
          system: "jira",
          label: `Creating issues in ${source.externalId}`,
          neededFor:
            "Turning a Finding into a Jira issue from the Insights. Reading does not depend on it.",
          subject,
          requires: `jira.source.${source.id}`,
          run: async () => {
            const [may, project] = await Promise.all([
              jira.mayCreateIssues(source.externalId),
              jira.getProject(source.externalId),
            ]);
            const types = (project.data.issueTypes ?? [])
              .filter((type) => !type.subtask)
              .map((type) => type.name);
            if (!may.data) {
              return {
                status: "warn",
                summary: `You may not create issues in ${source.externalId}. Findings can still be read and accepted.`,
                hint: "Ask a Jira administrator for the Create Issues permission in this project if you want teamwise to file issues for you.",
                from: may,
              };
            }
            if (types.length === 0) {
              return {
                status: "warn",
                summary: `You may create issues in ${source.externalId}, but Jira listed no kinds of issue for it.`,
                hint: "Teamwise reads the kinds from the project itself. Keep this row: this Jira version may list them elsewhere.",
                from: project,
              };
            }
            return {
              summary: `You may create issues in ${source.externalId}: ${types.join(", ")}.`,
              from: may,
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
            onConfirmed({
              type: "jiraSource",
              id: source.id,
              name: board.data.name,
            });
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
            // Asked for as the collector asks: in the board's own order.
            const fields = pickCustomFields(
              (await jira.listFields()).data,
              this.deps.jiraQaField ?? null
            );
            const issues = await jira.searchIssues({
              jql: inBoardOrder(`sprint = ${active.id}`, fields),
              maxResults: 1,
              withChangelog: true,
            });
            const summary = `${active.name} holds ${plural(issues.data.total, "issue")}, readable with their change history`;
            if (!fields.rank) {
              return {
                status: "warn",
                summary: `${summary}. Jira lists no Rank field to order them by.`,
                hint: "A sprint's issues will stand in whatever order Jira answers in, which may not be the order Jira's own board shows. Tell teamwise's developer what GET /rest/api/2/field lists for the field your boards rank by.",
                from: issues,
              };
            }
            return {
              summary: `${summary} and in the board's own order (${fields.rank}).`,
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
      checks.push({
        id: `jira.source.${source.id}.backlog`,
        system: "jira",
        label: `${source.kind === "PROJECT" ? "Jira project" : "Jira board"} ${source.externalId}: Backlog`,
        neededFor:
          "Showing the Backlog under the sprints, and moving issues in and out of a sprint.",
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
          if (!scrum) {
            return {
              summary:
                "No scrum board here, so there is no Backlog to read; the open issues are shown instead.",
            };
          }
          const backlog = await jira.listBacklog(scrum.id, { maxResults: 1 });
          return {
            summary: `The Backlog of "${scrum.name}" holds ${plural(backlog.data.total, "issue")}.`,
            from: backlog,
          };
        },
      });
      checks.push({
        id: `jira.source.${source.id}.past`,
        system: "jira",
        label: `${source.kind === "PROJECT" ? "Jira project" : "Jira board"} ${source.externalId}: closed sprints`,
        neededFor:
          "Each person's Usual on the Workload page, and what Teams finished and Carried over. Current work does not depend on it.",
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
          if (!scrum) {
            // Without sprints the past is what was resolved, week by week.
            const jql = `resolved >= -${RESOLVED_WEEKS * 7}d`;
            const board = boards[0];
            const resolved = board
              ? await jira.listBoardIssues(board.id, {
                  jql,
                  maxResults: 1,
                  fields: JIRA_PAST_FIELDS,
                })
              : await jira.searchIssues({
                  jql: `project = "${source.externalId}" AND ${jql}`,
                  maxResults: 1,
                  fields: JIRA_PAST_FIELDS,
                });
            const { total } = resolved.data;
            return total > 0
              ? {
                  summary: `No sprints here, so nobody has a Usual; the ${plural(total, "issue")} resolved in the last ${RESOLVED_WEEKS} weeks will be counted week by week.`,
                  from: resolved,
                }
              : {
                  status: "warn",
                  summary: `No sprints here, and Jira lists no issue resolved in the last ${RESOLVED_WEEKS} weeks.`,
                  hint: "If work was finished in that time, this workflow sets no resolution, and the Workload page has nothing to count per week for it.",
                  from: resolved,
                };
          }
          const closed = await jira.listClosedSprints(
            scrum.id,
            MAX_CLOSED_SPRINTS
          );
          const last = closed[0];
          if (!last) {
            return {
              summary: `Board "${scrum.name}" has no closed sprint yet, so nobody has a Usual on it.`,
            };
          }
          const issues = await jira.searchIssues({
            jql: `sprint = ${last.id}`,
            maxResults: 100,
            fields: JIRA_PAST_FIELDS,
          });
          const read = issues.data.issues.filter(
            (issue) => !issue.fields.parent
          );
          const closedAt = toIso(last.completeDate ?? last.endDate);
          const isDone = (issue: (typeof read)[number]) =>
            issue.fields.status?.statusCategory?.key === "done";
          const finished = read.filter((issue) =>
            finishedIn(
              {
                done: isDone(issue),
                resolvedAt: toIso(issue.fields.resolutiondate),
              },
              closedAt,
              false
            )
          ).length;
          const undated = read.filter(
            (issue) => isDone(issue) && !issue.fields.resolutiondate
          ).length;
          const summary = `${plural(closed.length, "closed sprint")} of "${scrum.name}" can be read back. ${last.name} held ${plural(issues.data.total, "issue")}${issues.data.total > issues.data.issues.length ? ` (the first ${issues.data.issues.length} looked at)` : ""}: of those that are not Sub-tasks, ${finished} finished in it and ${read.length - finished} Carried over.`;
          if (!closedAt) {
            return {
              status: "warn",
              summary,
              hint: `Jira gave no date for when ${last.name} closed, so an issue counts as finished in it only when it is done and in no later sprint. Tell teamwise's developer what GET /rest/agile/1.0/board/${scrum.id}/sprint answers for "completeDate".`,
              from: issues,
            };
          }
          if (undated > 0) {
            return {
              status: "warn",
              summary,
              hint: `${plural(undated, "issue")} of ${last.name} ${undated === 1 ? "is" : "are"} done without a resolution date. Teamwise counts such an issue as finished in the last sprint it was in.`,
              from: issues,
            };
          }
          return { summary, from: issues };
        },
      });
    }
    return checks;
  }

  // ── GitLab ────────────────────────────────────────────────────────────────

  private gitlabChecks(targets: CheckTargets): Check[] {
    const { gitlab, onConfirmed } = this.deps;
    const AUTH = "gitlab.auth";
    let username: string | null = null;
    let avatarUrl: string | null = null;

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
          avatarUrl = response.data.avatar_url ?? null;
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
        id: "gitlab.people",
        system: "gitlab",
        label: "Search people in GitLab",
        neededFor:
          "Picking a Member from GitLab instead of typing their username.",
        requires: AUTH,
        run: async () => {
          const response = await gitlab.searchUsers({
            search: username!,
            perPage: 10,
          });
          const found = response.data.some(
            (user) => user.username.toLowerCase() === username!.toLowerCase()
          );
          return found
            ? {
                summary: "People search works: it finds you by your username.",
                from: response,
              }
            : {
                status: "warn",
                summary: `People search answered with ${plural(response.data.length, "person", "people")}, and you are not among them.`,
                hint: "An administrator may have limited who can list users. A Member can still be added by typing their username.",
                from: response,
              };
        },
      },
      {
        id: "gitlab.avatar",
        system: "gitlab",
        label: "Read an avatar from GitLab",
        neededFor: AVATARS_NEEDED_FOR,
        requires: AUTH,
        run: () =>
          avatarOutcome(gitlab, "GitLab", "GITLAB_BASE_URL", avatarUrl),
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
      // What the lead Excluded the Repository from is not read, so whether
      // it could be read is not asked either.
      const add = (what: Exclusion, check: Check) => {
        if (!repository.excluded?.includes(what)) checks.push(check);
      };

      checks.push({
        ...common,
        id: PROJECT,
        label: `Repository ${repository.gitlabPath}`,
        neededFor: "Everything about this Repository.",
        requires: AUTH,
        run: async () => {
          const response = await gitlab.getProject(ref);
          onConfirmed({
            type: "repository",
            id: repository.id,
            project: response.data,
          });
          return {
            summary: `"${response.data.path_with_namespace}" is readable (default branch: ${response.data.default_branch ?? "none"}).`,
            from: response,
          };
        },
      });

      add("insights", {
        ...common,
        id: `${base}.clone`,
        label: `Clone of ${repository.gitlabPath}`,
        neededFor:
          "The Insights: technical debt and everything else worked out from the history of the code. The dashboards do not depend on it.",
        requires: PROJECT,
        run: async () => {
          // The Insights are an addition: without a clone the rest still
          // works, so whatever goes wrong here is a warning.
          try {
            const clone = await this.deps.clones.sync(repository.gitlabPath);
            const branches = (
              await clone.read([
                "for-each-ref",
                "--format=%(refname:short)",
                "refs/heads",
              ])
            )
              .split("\n")
              .filter(Boolean);
            const commits = (await clone.branch(repository.coverageBranch))
              ? Number(
                  (
                    await clone.read([
                      "rev-list",
                      "--count",
                      repository.coverageBranch,
                    ])
                  ).trim()
                )
              : null;
            return commits === null
              ? {
                  status: "warn",
                  summary: `Cloned ${plural(branches.length, "branch", "branches")}, but ${repository.coverageBranch} is not among them, so its history is not read.`,
                  hint: "The Insights read the history of the Repository's coverage branch. Set it to a branch that exists under Settings > Projects.",
                }
              : {
                  summary: `Cloned ${plural(branches.length, "branch", "branches")}; ${repository.coverageBranch} has ${plural(commits, "commit")}.`,
                };
          } catch (error) {
            if (!(error instanceof IntegrationError)) throw error;
            return {
              status: "warn",
              summary: `${error.message} The Insights stay empty for this Repository.`,
              detail: error.detail,
              hint:
                error.kind === "unauthorized" || error.kind === "forbidden"
                  ? "Cloning needs the token's read_repository scope (or api), and at least the Reporter role in the Repository. Create a token that has it and put it in GITLAB_TOKEN."
                  : error.kind === "unexpected_status"
                    ? "Check that git is installed on this machine (git --version) and that GitLab allows cloning over HTTPS. Keep this row: the details say what git answered."
                    : hintFor("gitlab", error.kind),
              from: { endpoint: error.endpoint, httpStatus: null },
            };
          }
        },
      });

      add("environments", {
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

      add("environments", {
        ...common,
        id: `${base}.gaps`,
        label: `${repository.name}: compare Deployment Paths`,
        neededFor: "Gaps between Environments.",
        requires: PROJECT,
        run: async () => {
          if (repository.deploymentPaths.length === 0) {
            return {
              status: "warn",
              summary:
                "No Deployment Paths are set up for this Repository yet.",
              hint: "Add them under Settings > Projects.",
            };
          }
          const lines: string[] = [];
          const broken: string[] = [];
          const unknownHeads: string[] = [];
          let last: IntegrationResponse<unknown> | undefined;
          for (const path of repository.deploymentPaths) {
            const name = `${path.source.name} → ${path.target.name}`;
            try {
              // Commits in the source that the target does not have yet.
              const response = await gitlab.compare(
                ref,
                path.target.branch,
                path.source.branch
              );
              last = response;
              // A squashed Deployment leaves its commits listed as waiting
              // although their changes crossed: teamwise sets them aside by
              // where the source stood when it was last squashed in.
              const squashed =
                response.data.commits.length > 0
                  ? await readSquashedMerges(
                      gitlab,
                      ref,
                      path.source.branch,
                      path.target.branch
                    )
                  : [];
              const head = squashed.find((merge) => merge.head)?.head;
              let since: typeof response.data.commits | null = null;
              if (head) {
                try {
                  since = (await gitlab.compare(ref, head, path.source.branch))
                    .data.commits;
                } catch (error) {
                  if (
                    !(error instanceof IntegrationError) ||
                    error.kind !== "not_found"
                  ) {
                    throw error;
                  }
                  unknownHeads.push(name);
                }
              }
              const left = withoutSquashed(response.data.commits, {
                sinceLastSquash: since,
                squashCommits: new Set(),
              });
              lines.push(
                `${name}: ${plural(left.commits.length, "commit")} waiting${
                  left.squashedCount > 0
                    ? ` (${left.squashedCount} more already crossed in a squashed merge)`
                    : ""
                }`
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
          const total = repository.deploymentPaths.length;
          if (broken.length > 0) {
            return {
              status: "warn",
              summary: `${total - broken.length} of ${plural(total, "Deployment Path")} could be compared.`,
              detail: [
                `Could not compare: ${broken.join(", ")} (a branch is missing).`,
                ...lines,
              ].join(" "),
              hint: "Correct the branch names under Settings > Projects.",
              from: last,
            };
          }
          if (unknownHeads.length > 0) {
            return {
              status: "warn",
              summary: `All ${plural(total, "Deployment Path")} compared, but what a squashed merge already took across could not be told.`,
              detail: `GitLab no longer knows the commit the source was at when it was last squashed in: ${unknownHeads.join(", ")}. ${lines.join("; ")}.`,
              hint: "Commits whose changes already crossed are counted as waiting on these Deployment Paths until the next Deployment.",
              from: last,
            };
          }
          return {
            summary: `All ${plural(total, "Deployment Path")} compared.`,
            detail: `${lines.join("; ")}.`,
            from: last,
          };
        },
      });

      add("tests", {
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

      add("tests", {
        ...common,
        id: `${base}.tests`,
        label: `${repository.name}: test report on ${repository.coverageBranch}`,
        neededFor:
          "How many tests each Repository has, which failed, and how long they take.",
        requires: PROJECT,
        skipWhen: {
          not_found:
            "This GitLab has no test report for pipelines, or no pipeline to read one from.",
        },
        run: async () => {
          const list = await gitlab.listPipelines(ref, {
            ref: repository.coverageBranch,
            perPage: 10,
          });
          const finished = list.data.find(
            (pipeline) =>
              pipeline.status === "success" || pipeline.status === "failed"
          );
          if (!finished) {
            return {
              status: "warn",
              summary: `No pipeline has finished on "${repository.coverageBranch}" among the latest ${list.data.length}.`,
              from: list,
            };
          }
          const summary = await gitlab.getPipelineTestReportSummary(
            ref,
            finished.id
          );
          const total = summary.data.total;
          const count = total?.count ?? 0;
          if (count === 0) {
            return {
              status: "warn",
              summary: `Pipeline ${finished.id} published no test report.`,
              hint: "GitLab only knows a pipeline's tests when a CI job uploads a JUnit file under `artifacts:reports:junit`. Until one does, this Repository shows no tests; coverage is unaffected.",
              from: summary,
            };
          }
          // The list of tests comes from the full report; read it once to
          // know it answers and how large it is.
          const report = await gitlab.getPipelineTestReport(ref, finished.id);
          const listed = (report.data.test_suites ?? []).reduce(
            (sum, suite) => sum + (suite.test_cases?.length ?? 0),
            0
          );
          const timed = (report.data.test_suites ?? []).some((suite) =>
            (suite.test_cases ?? []).some(
              (test) => (test.execution_time ?? 0) > 0
            )
          );
          return {
            summary: `Pipeline ${finished.id}: ${plural(count, "test")} in ${plural(summary.data.test_suites?.length ?? 0, "suite")}, ${total?.failed ?? 0} failed, ${Math.round(total?.time ?? 0)} s of test time. The full report lists ${plural(listed, "test")}${timed ? " with their times" : ", without times"}.`,
            from: report,
          };
        },
      });

      add("releases", {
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

      add("vulnerabilities", {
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

      add("mergeRequests", {
        ...common,
        id: `${base}.merge-requests`,
        label: `${repository.name}: Merge Requests`,
        neededFor:
          "The Merge Request list with the status of each open one, stale ones, their comments, Deployments and merges down on the timeline and AI summaries.",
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
          // The list carries no pipeline; the status of an open one needs it.
          const single = await gitlab.getMergeRequest(ref, sample.iid);
          const pipeline = single.data.head_pipeline?.status;
          const discussions = await gitlab.listMergeRequestDiscussions(
            ref,
            sample.iid,
            { perPage: 20 }
          );
          const comments = discussions.data
            .flatMap((discussion) => discussion.notes)
            .filter((note) => !note.system).length;
          // An AI review also reads the most-changed files whole.
          const changed = diffs.data.find(
            (file) => !file.deleted_file && file.new_path
          );
          let whole: string | null = null;
          if (changed?.new_path && single.data.sha) {
            try {
              const file = await gitlab.getFile(
                ref,
                changed.new_path,
                single.data.sha
              );
              whole = `${changed.new_path} was read whole (${plural(file.data.content.split("\n").length, "line")}).`;
            } catch (error) {
              if (!(error instanceof IntegrationError)) throw error;
              return {
                status: "warn",
                summary: `${summary}. !${sample.iid} was read, but not the file ${changed.new_path} as a whole: ${error.message}`,
                detail: error.detail,
                hint: "AI reviews still work from the changed lines; they cannot show the model what surrounds a change. The token may lack read_repository.",
                from: diffs,
              };
            }
          }
          return {
            detail: whole,
            summary: `${summary}. !${sample.iid} was read in full: its changed files, its ${plural(approvals.data.approved_by?.length ?? 0, "approval")}, ${pipeline ? `its latest pipeline (${pipeline})` : "that it has no pipeline"} and ${discussions.data.length === 20 ? "its first 20 comment threads" : plural(comments, "comment")}.${single.data.sha ? "" : " GitLab did not name its latest commit, so an AI summary cannot tell when the changes have moved on."}`,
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
          const chosen = response.data.data.find(({ id }) => id === model);
          const window = chosen ? reportedWindow(chosen) : null;
          return {
            summary: `${plural(ids.length, "model")} available: ${shown}.`,
            // A Merge Request review is sized to this.
            detail:
              window !== null
                ? `The gateway says ${model} reads ${window.toLocaleString("en-US")} tokens at once; a Merge Request review is sized to that.`
                : `The gateway does not say how much ${model} reads at once. A Merge Request review assumes LLM_CONTEXT_TOKENS from .env, or ${ASSUMED_WINDOW_TOKENS.toLocaleString("en-US")} tokens when that is blank, and lowers it when the gateway refuses a request as too long.`,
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
            // Room to think: a model that thinks first writes nothing in
            // the few tokens the word itself needs.
            maxTokens: CHECK_ANSWER_TOKENS,
          });
          const reply = response.data.choices[0]!.message.content?.trim();
          if (!reply) {
            const thought =
              response.data.choices[0]!.finish_reason === "length";
            return {
              status: "warn",
              summary: thought
                ? `${model} used ${CHECK_ANSWER_TOKENS.toLocaleString("en-US")} tokens before writing a word, as a model that thinks first can.`
                : `${model} answered with no text.`,
              hint: thought
                ? "Teamwise gives such a model more room when it writes a note, so notes will be slow. Another model under Settings > AI may answer sooner."
                : "Try another model under Settings > AI.",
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
        id: "llm.stream",
        system: "llm",
        label: "Watch the model answer as it writes",
        neededFor:
          "Showing a model's thinking and its text while a note is being written.",
        requires: "llm.chat",
        run: async () => {
          let pieces = 0;
          let thought = false;
          let response: Awaited<ReturnType<LlmClient["chat"]>>;
          try {
            response = await llm.chat({
              model: model!,
              messages: [
                { role: "user", content: "Count from one to five, in words." },
              ],
              maxTokens: CHECK_ANSWER_TOKENS,
              watch: (piece) => {
                pieces += 1;
                thought ||= Boolean(piece.thinking);
              },
            });
          } catch (error) {
            // The same request went through unstreamed a moment ago, so a
            // refusal here is of the streaming, which teamwise can do without.
            if (
              !(error instanceof IntegrationError) ||
              error.kind !== "unexpected_status"
            ) {
              throw error;
            }
            return {
              status: "warn",
              summary: `The gateway refused a streamed request (${error.httpStatus ?? "no status"}).`,
              detail: error.detail,
              hint: "Notes are still written: teamwise asks the plain way once a streamed request is refused. The screen then shows the steps it takes, but not the text as it comes.",
            };
          }
          if (pieces === 0) {
            return {
              status: "warn",
              summary: `${model} answered all at once: the gateway does not stream.`,
              hint: "Notes are still written. The screen shows the steps teamwise takes, but not the text as it comes.",
              from: response,
            };
          }
          return {
            summary: `${model} answered in ${plural(pieces, "piece")}${thought ? ", thinking aloud first" : ""}.`,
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
            maxTokens: CHECK_ANSWER_TOKENS,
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
