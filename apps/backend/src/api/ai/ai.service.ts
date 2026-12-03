import { createHash } from "node:crypto";
import { Inject, Injectable, NotFoundException } from "@nestjs/common";

import type {
  ActionTarget,
  AiNote,
  AiNoteKind,
  AiStatus,
  AskAnswer,
  AskMessage,
  DraftComment,
} from "@teamwise/contracts";

import { excerpt, mergeRequestReference } from "../../collect/helpers";
import type { AppConfig } from "../../config/config";
import { APP_CONFIG } from "../../config/config.module";
import { GitlabClient } from "../../integrations/gitlab/gitlab.client";
import { IntegrationError } from "../../integrations/http/integration-error";
import { JiraClient } from "../../integrations/jira/jira.client";
import {
  LlmClient,
  type LlmMessage,
  type LlmTool,
} from "../../integrations/llm/llm.client";
import { PrismaService } from "../../shared/prisma/prisma.service";
import { DashboardsService } from "../dashboards/dashboards.service";
import { SettingsService } from "../settings/settings.service";
import {
  attentionText,
  environmentsText,
  mergeRequestsText,
  qualityText,
  releasesText,
  sprintsText,
  timelineText,
} from "./context";

const MODELS_CACHE_MS = 5 * 60_000;
/** How many times the model may ask for data before it must answer. */
const MAX_TOOL_ROUNDS = 5;
const TOOL_RESULT_LIMIT = 14_000;
const DIFF_BUDGET = 24_000;
const DIFF_PER_FILE = 3_000;

const RULES = [
  "You work inside teamwise, a dashboard a software team lead uses to follow their projects in Jira and GitLab.",
  "Use only the data you are given. If it does not say, say that it does not; never guess or invent an issue, a person or a number.",
  "Name Jira issues by key and Merge Requests by reference (such as atlas/backend!318).",
  "Vocabulary: a Repository is a GitLab codebase; an Environment is a long-lived branch such as develop or master; a Promotion Path is a pair of Environments changes flow between; a Gap is the commits one Environment has that the other lacks; a Release is a tag marking a production deployment.",
  "Pipeline results are not proof that something is deployed; do not say something is live.",
  'Write plain text without Markdown: short paragraphs, and lines starting with "- " for lists. Be brief and specific.',
].join("\n");

const hash = (text: string) => createHash("sha256").update(text).digest("hex");
const today = () => new Date().toISOString().slice(0, 10);

type ToolRun = {
  label: string;
  run: (args: Record<string, unknown>) => Promise<string>;
};

/**
 * The AI features, through the company's OpenAI-compatible gateway. A model
 * only ever reads here: what it writes is shown to the team lead as a note
 * or a draft, and nothing it produces is sent to Jira or GitLab by teamwise.
 */
@Injectable()
export class AiService {
  private models: { at: number; ids: string[] } | null = null;

  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly prisma: PrismaService,
    private readonly llm: LlmClient,
    private readonly jira: JiraClient,
    private readonly gitlab: GitlabClient,
    private readonly settings: SettingsService,
    private readonly dashboards: DashboardsService
  ) {}

  // ── Models ────────────────────────────────────────────────────────────────

  async status(): Promise<AiStatus> {
    const configured = this.llm.http.isConfigured;
    const chosen =
      (await this.settings.get()).aiModel ??
      this.config.integrations.llm.defaultModel;
    if (!configured) {
      return {
        configured,
        model: chosen,
        models: [],
        problem: "AI is off: LLM_BASE_URL or LLM_API_KEY is blank in .env.",
      };
    }
    try {
      const models = await this.listModels();
      return {
        configured,
        model: chosen ?? models[0] ?? null,
        models,
        problem: null,
      };
    } catch (error) {
      if (!(error instanceof IntegrationError)) throw error;
      return { configured, model: chosen, models: [], problem: error.message };
    }
  }

  private async listModels(): Promise<string[]> {
    if (this.models && Date.now() - this.models.at < MODELS_CACHE_MS) {
      return this.models.ids;
    }
    const response = await this.llm.listModels();
    const ids = response.data.data.map((model) => model.id).sort();
    this.models = { at: Date.now(), ids };
    return ids;
  }

  private async model(): Promise<string> {
    const chosen =
      (await this.settings.get()).aiModel ??
      this.config.integrations.llm.defaultModel;
    if (chosen) return chosen;
    const [first] = await this.listModels();
    if (!first) {
      throw new IntegrationError({
        system: "llm",
        kind: "unexpected_shape",
        message:
          "The LLM gateway lists no models. Choose one under Settings > AI or set LLM_DEFAULT_MODEL in .env.",
      });
    }
    return first;
  }

  private async complete(
    system: string,
    user: string,
    maxTokens = 900
  ): Promise<{ content: string; model: string }> {
    const model = await this.model();
    const response = await this.llm.chat({
      model,
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      maxTokens,
    });
    const content = response.data.choices[0]!.message.content?.trim();
    if (!content) {
      throw new IntegrationError({
        system: "llm",
        kind: "unexpected_shape",
        message: `${model} answered with no text. Try another model under Settings > AI.`,
      });
    }
    return { content, model };
  }

  // ── Notes: written once, kept until asked for again ───────────────────────

  private async storedNote(
    kind: AiNoteKind,
    subject: string,
    inputHash: string | null
  ): Promise<AiNote | null> {
    const row = await this.prisma.aiNote.findUnique({
      where: { kind_subject: { kind, subject } },
    });
    if (!row) return null;
    return {
      kind,
      subject,
      model: row.model,
      content: row.content,
      createdAt: row.updatedAt.toISOString(),
      outdated: inputHash !== null && row.inputHash !== inputHash,
    };
  }

  private async writeNote(
    kind: AiNoteKind,
    subject: string,
    input: string,
    prompt: { system: string; user: string }
  ): Promise<AiNote> {
    const { content, model } = await this.complete(prompt.system, prompt.user);
    const fields = { model, content, inputHash: hash(input) };
    const row = await this.prisma.aiNote.upsert({
      where: { kind_subject: { kind, subject } },
      create: { kind, subject, ...fields },
      update: fields,
    });
    return {
      kind,
      subject,
      model,
      content,
      createdAt: row.updatedAt.toISOString(),
      outdated: false,
    };
  }

  private async overview(): Promise<string> {
    const [attention, environments, sprints, releases, quality] =
      await Promise.all([
        this.dashboards.attention(),
        this.dashboards.environments(),
        this.dashboards.sprints(),
        this.dashboards.releases(),
        this.dashboards.quality(),
      ]);
    return [
      ...attentionText(attention),
      ...sprintsText(sprints),
      ...environmentsText(environments),
      ...releasesText(releases),
      ...qualityText(quality),
    ].join("\n");
  }

  async briefing(options: { generate: boolean }): Promise<AiNote | null> {
    const input = await this.overview();
    if (!options.generate) {
      return this.storedNote("briefing", "daily", hash(input));
    }
    return this.writeNote("briefing", "daily", input, {
      system: `${RULES}\n\nWrite the lead's briefing for today. Start with the one or two things that most need them personally, then what is at risk in the team, then anything waiting to be promoted or released. Leave out whatever is fine. At most 14 lines.`,
      user: `Today is ${today()}.\n\n${input || "Nothing has been collected yet."}`,
    });
  }

  async sprintRisks(
    projectId: string,
    options: { generate: boolean }
  ): Promise<AiNote | null> {
    const sprints = await this.dashboards.sprints();
    const project = sprints.projects.find((p) => p.projectId === projectId);
    if (!project)
      throw new NotFoundException("That Project has no sprint data.");
    const input = sprintsText(sprints, { issues: true, projectId }).join("\n");
    if (!options.generate) {
      return this.storedNote("sprint_risks", projectId, hash(input));
    }
    return this.writeNote("sprint_risks", projectId, input, {
      system: `${RULES}\n\nPoint out what puts this sprint at risk: work that is blocked, stalled or unassigned, too much still open for the days left, one person carrying too much, due dates about to pass. For each risk name the issues and suggest one concrete next step for the lead. If nothing looks at risk, say so in one line. At most 10 lines.`,
      user: `Today is ${today()}. Project: ${project.projectName}.\n\n${input || "No sprint data."}`,
    });
  }

  async mergeRequestSummary(
    gitlabProjectId: number,
    iid: number,
    options: { regenerate: boolean }
  ): Promise<AiNote> {
    const [mr, diffs] = await Promise.all([
      this.gitlab.getMergeRequest(gitlabProjectId, iid),
      this.gitlab.listMergeRequestDiffs(gitlabProjectId, iid, { perPage: 40 }),
    ]);
    const reference = mergeRequestReference(mr.data.web_url, iid);

    const shown: string[] = [];
    const left: string[] = [];
    let used = 0;
    for (const file of diffs.data) {
      const path = file.new_path ?? file.old_path ?? "(unknown file)";
      const diff = (file.diff ?? "").slice(0, DIFF_PER_FILE);
      if (used + diff.length > DIFF_BUDGET) {
        left.push(path);
        continue;
      }
      used += diff.length;
      shown.push(
        `### ${path}${file.new_file ? " (new file)" : file.deleted_file ? " (deleted)" : ""}\n${diff}${(file.diff ?? "").length > DIFF_PER_FILE ? "\n… (cut short)" : ""}`
      );
    }
    const input = [
      `Merge Request ${reference}: ${mr.data.title}`,
      `By ${mr.data.author?.name ?? "unknown"}, ${mr.data.source_branch} into ${mr.data.target_branch}.`,
      mr.data.description
        ? `Description:\n${mr.data.description}`
        : "No description.",
      "",
      `Changed files (${diffs.data.length}${diffs.data.length >= 40 ? " or more" : ""}):`,
      ...shown,
      ...(left.length > 0
        ? [`Also changed, not shown: ${left.join(", ")}`]
        : []),
    ].join("\n");

    if (!options.regenerate) {
      const stored = await this.storedNote(
        "merge_request_summary",
        reference,
        hash(input)
      );
      if (stored && !stored.outdated) return stored;
    }
    return this.writeNote("merge_request_summary", reference, input, {
      system: `${RULES}\n\nSummarise this Merge Request for a reviewer who has two minutes: what it changes and why, in three or four lines; then what deserves a careful look (risky logic, missing tests, anything surprising). Say plainly when you were shown only part of the changes.`,
      user: input,
    });
  }

  // ── Drafts ────────────────────────────────────────────────────────────────

  async draftComment(
    target: ActionTarget,
    intent: string
  ): Promise<DraftComment> {
    let about: string;
    if (target.type === "jira_issue") {
      const [found, comments] = await Promise.all([
        this.jira.searchIssues({
          jql: `key in (${target.issueKey})`,
          maxResults: 1,
        }),
        this.jira.listComments(target.issueKey, { maxResults: 5 }),
      ]);
      const issue = found.data.issues[0];
      if (!issue) {
        throw new NotFoundException(`Jira has no issue ${target.issueKey}.`);
      }
      about = [
        `Jira issue ${issue.key}: ${issue.fields.summary ?? ""}`,
        `Status ${issue.fields.status?.name ?? "unknown"}, assigned to ${issue.fields.assignee?.displayName ?? "nobody"}.`,
        "Latest comments, newest first:",
        ...comments.data.comments.map(
          (comment) =>
            `- ${comment.author?.displayName ?? "Someone"}: ${excerpt(comment.body, 400)}`
        ),
      ].join("\n");
    } else {
      const mr = await this.gitlab.getMergeRequest(
        target.gitlabProjectId,
        target.iid
      );
      about = [
        `Merge Request ${target.reference}: ${mr.data.title}`,
        `By ${mr.data.author?.name ?? "unknown"}, ${mr.data.source_branch} into ${mr.data.target_branch}.`,
        mr.data.description
          ? `Description: ${excerpt(mr.data.description, 1200)}`
          : "No description.",
      ].join("\n");
    }
    const { content, model } = await this.complete(
      `${RULES}\n\nDraft a comment the lead will read, edit and post themselves. Write it in the first person as the lead, direct and courteous, a few sentences at most. Reply with the comment text only: no preamble, no quotation marks, no sign-off.`,
      `${about}\n\nThe comment should get this across: ${intent}`,
      400
    );
    return { body: content, model };
  }

  // ── Questions ─────────────────────────────────────────────────────────────

  private tools(): Record<
    string,
    ToolRun & { description: string; parameters?: Record<string, unknown> }
  > {
    const d = this.dashboards;
    return {
      get_attention: {
        label: "Needs my attention",
        description:
          "Everything currently needing the lead's attention, personal and team, with details.",
        run: async () => attentionText(await d.attention(), 80).join("\n"),
      },
      get_sprints: {
        label: "Sprints",
        description:
          "Active sprints with every issue (status, assignee, points, due date, blocked or stalled) and each person's workload.",
        run: async () =>
          sprintsText(await d.sprints(), { issues: true }).join("\n"),
      },
      get_environments: {
        label: "Environments",
        description:
          "Each Repository's Environments with pipeline results, and the Gap along each Promotion Path including the commits waiting.",
        run: async () =>
          environmentsText(await d.environments(), { commits: true }).join(
            "\n"
          ),
      },
      get_merge_requests: {
        label: "Merge Requests",
        description:
          "Open Merge Requests (author, reviewers, branches, stale or not) and the recently merged ones.",
        run: async () => mergeRequestsText(await d.mergeRequests()).join("\n"),
      },
      get_releases_and_dates: {
        label: "Releases and timeline",
        description:
          "Releases per Repository, unreleased commits, Jira versions, and dated events behind and ahead (promotions, sprint dates, due dates).",
        run: async () =>
          [
            ...releasesText(await d.releases()),
            ...timelineText(await d.timeline(), today()),
          ].join("\n"),
      },
      get_quality: {
        label: "Coverage and vulnerabilities",
        description:
          "Test coverage per Repository and open, resolved and dismissed vulnerabilities per Package.",
        run: async () => qualityText(await d.quality()).join("\n"),
      },
      search_jira: {
        label: "Jira search",
        description:
          "Searches Jira with a JQL query and returns up to 20 issues. Use for anything the other tools do not cover.",
        parameters: {
          type: "object",
          properties: {
            jql: { type: "string", description: "A JQL query." },
          },
          required: ["jql"],
        },
        run: async (args) => {
          const jql = typeof args.jql === "string" ? args.jql : "";
          if (!jql.trim()) return "No JQL was given.";
          const found = await this.jira.searchIssues({ jql, maxResults: 20 });
          return [
            `${found.data.total} issues match; showing ${found.data.issues.length}.`,
            ...found.data.issues.map(
              (issue) =>
                `- ${issue.key} [${issue.fields.status?.name ?? "?"}] ${issue.fields.summary ?? ""} (${issue.fields.assignee?.displayName ?? "unassigned"})`
            ),
          ].join("\n");
        },
      },
    };
  }

  async ask(messages: AskMessage[]): Promise<AskAnswer> {
    const model = await this.model();
    const tools = this.tools();
    const offered: LlmTool[] = Object.entries(tools).map(([name, tool]) => ({
      type: "function",
      function: {
        name,
        description: tool.description,
        parameters: tool.parameters ?? { type: "object", properties: {} },
      },
    }));

    const conversation: LlmMessage[] = [
      {
        role: "system",
        // The overview travels with every question, so a model that does not
        // call tools can still answer the common ones.
        content: `${RULES}\n\nAnswer the lead's question. An overview follows; call a tool when you need the details behind it.\n\nToday is ${today()}.\n\n${await this.overview()}`,
      },
      ...messages.map((message): LlmMessage =>
        message.role === "user"
          ? { role: "user", content: message.content }
          : { role: "assistant", content: message.content }
      ),
    ];
    const consulted: string[] = [];

    for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
      const response = await this.llm.chat({
        model,
        messages: conversation,
        // On the last round no tools are offered, which forces an answer.
        tools: round < MAX_TOOL_ROUNDS ? offered : undefined,
        maxTokens: 1200,
      });
      const { message } = response.data.choices[0]!;
      const calls = message.tool_calls ?? [];
      if (calls.length === 0) {
        return {
          content:
            message.content?.trim() ||
            "The model gave no answer. Try rephrasing the question.",
          model,
          consulted,
        };
      }
      conversation.push({
        role: "assistant",
        // An empty string rather than null: some OpenAI-compatible gateways
        // insist that content is text even beside a tool call.
        content: message.content ?? "",
        tool_calls: calls.map((call) => ({ ...call, type: "function" })),
      });
      for (const call of calls) {
        const tool = tools[call.function.name];
        let result: string;
        if (!tool) {
          result = `There is no tool named ${call.function.name}.`;
        } else {
          if (!consulted.includes(tool.label)) consulted.push(tool.label);
          try {
            let args: Record<string, unknown> = {};
            try {
              args = JSON.parse(call.function.arguments || "{}") as Record<
                string,
                unknown
              >;
            } catch {
              // A model that sends broken arguments gets the tool's default.
            }
            result = (await tool.run(args)) || "Nothing to show.";
          } catch (error) {
            result = `That lookup failed: ${error instanceof Error ? error.message : String(error)}`;
          }
        }
        conversation.push({
          role: "tool",
          tool_call_id: call.id,
          content: result.slice(0, TOOL_RESULT_LIMIT),
        });
      }
    }
    return {
      content: "The model kept asking for data without answering.",
      model,
      consulted,
    };
  }
}
