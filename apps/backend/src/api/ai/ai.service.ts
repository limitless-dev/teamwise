import { createHash } from "node:crypto";
import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from "@nestjs/common";

import type {
  ActionTarget,
  AiNote,
  AiNoteKind,
  AiStatus,
  AskAnswer,
  AskMessage,
  DraftComment,
  FindingIssueDraft,
  MergeRequest,
  MergeRequestSummaryState,
  PersonRef,
} from "@teamwise/contracts";

import { excerpt, mergeRequestReference } from "../../collect/helpers";
import { JiraLinks } from "../../collect/jira-links";
import { withPath } from "../../collect/workspace";
import type { AppConfig } from "../../config/config";
import { APP_CONFIG } from "../../config/config.module";
import { RepositoryClones } from "../../integrations/git/repository-clones";
import { GitlabClient } from "../../integrations/gitlab/gitlab.client";
import { IntegrationError } from "../../integrations/http/integration-error";
import { JiraClient } from "../../integrations/jira/jira.client";
import {
  LlmClient,
  type LlmMessage,
  type LlmPiece,
  type LlmTool,
} from "../../integrations/llm/llm.client";
import { PrismaService } from "../../shared/prisma/prisma.service";
import { IdentityService } from "../app-info/identity.service";
import { DashboardsService } from "../dashboards/dashboards.service";
import { currentIssues } from "../dashboards/sprint-enrichment";
import { findingFacts } from "../insights/finding-issues.service";
import { InsightsService } from "../insights/insights.service";
import { holderName } from "../settings/placeholders";
import { SettingsService } from "../settings/settings.service";
import {
  attentionText,
  environmentsText,
  mergeRequestsText,
  releasesText,
  sprintsText,
  testsText,
  timelineText,
  vulnerabilitiesText,
} from "./context";
import {
  ASSUMED_WINDOW_TOKENS,
  moreRoom,
  MOST_ANSWER_TOKENS,
  overflow,
  reportedWindow,
  reviewBudget,
  shrunk,
  type ContextWindow,
} from "./context-window";
import { referenceBook, referencesIn, type ReferenceBook } from "./references";
import { capped, fitDiffs, isNoise, type ChangedFile } from "./review-input";
import type { WritingProgress } from "./writings";

const MODELS_CACHE_MS = 5 * 60_000;
/** How many Findings a model is asked to order, and how much of each file it sees. */
const DEBT_ORDER_FILES = 12;
const DEBT_ORDER_EXCERPT = 2_000;
/** How many of an Area's files a model reads the beginning of for a guide. */
const ONBOARDING_FILES = 4;
/** How many times the model may ask for data before it must answer. */
const MAX_TOOL_ROUNDS = 5;
const TOOL_RESULT_LIMIT = 14_000;
/** Changed files are read a page at a time, up to this many pages. */
const DIFF_PAGE = 100;
const DIFF_PAGES = 10;
/** How many changed files are also read whole, and how long one may be. */
const WHOLE_FILES = 8;
const WHOLE_FILE_CHARS = 60_000;
/** How often a review is fitted again after the gateway calls it too long. */
const REFITS = 2;
const JIRA_KEY = /\b[A-Z][A-Z0-9]+-\d+\b/;
/** How many summaries of one Merge Request are kept; older ones are dropped. */
const SUMMARY_RUNS_KEPT = 20;

const RULES = [
  "You work inside teamwise, a dashboard a software team lead uses to follow their projects in Jira and GitLab.",
  "Use only the data you are given. If it does not say, say that it does not; never guess or invent an issue, a person or a number.",
  "Name Jira issues by key and Merge Requests by reference (such as atlas/backend!318).",
  "Vocabulary: a Repository is a GitLab codebase; an Environment is a long-lived branch such as develop or master; a Deployment Path is a pair of Environments changes flow between; a Deployment is a merge up a Deployment Path (develop into test) and a Merge down a merge back against one (test into develop); a Gap is the commits one Environment has that the other lacks; a Release is a tag marking a Deployment to production.",
  "A Deployment is a merge and a pipeline result says how its pipeline went; neither is proof of what is running, so do not say something is live.",
].join("\n");

/**
 * The shape of anything the lead reads on a screen. The web app draws
 * exactly this (`AiText`): the opening sentence stands out, groups get a
 * heading, and bold marks what to act on. Text that ignores it still reads.
 */
const SCANNABLE = [
  "Format the answer in simple Markdown, for someone who will scan it before reading it:",
  "- Open with one plain sentence that gives the bottom line. No heading above it and no greeting.",
  '- After it, write short "- " bullets with one thing in each. When they fall into more than one group, put a "## " heading of a few words above each group.',
  "- In a bullet, put ** around the few words that say what is wrong or what to do, and around nothing else. Never bold a whole bullet.",
  "- Use a table only to compare several people or Repositories on the same measures. No code blocks, no links, no closing summary.",
  "Be brief and specific.",
].join("\n");

/** RULES, then the layout, then what this particular text is for. */
const scannable = (task: string) => `${RULES}\n\n${SCANNABLE}\n\n${task}`;

/**
 * A Repository where a model was always told its GitLab path: the Title, when
 * the lead gave one, goes in front of it.
 */
const byPath = (repository: {
  name: string;
  titled: boolean;
  gitlabPath: string;
}) => (repository.titled ? withPath(repository) : repository.gitlabPath);

const hash = (text: string) => createHash("sha256").update(text).digest("hex");
const today = () => new Date().toISOString().slice(0, 10);

/** A note as stored: one row for each time it was written. */
type NoteRow = {
  id: string;
  kind: string;
  subject: string;
  model: string;
  content: string;
  inputHash: string | null;
  revision: string | null;
  ranByUsername: string | null;
  ranByName: string | null;
  createdAt: Date;
};

function toNote(row: NoteRow, book: ReferenceBook, outdated: boolean): AiNote {
  return {
    id: row.id,
    kind: row.kind as AiNoteKind,
    subject: row.subject,
    model: row.model,
    content: row.content,
    references: referencesIn(row.content, book),
    createdAt: row.createdAt.toISOString(),
    ranBy: ranBy(row),
    outdated,
  };
}

const ranBy = (
  row: Pick<NoteRow, "ranByUsername" | "ranByName">
): PersonRef | null =>
  row.ranByUsername
    ? { username: row.ranByUsername, name: row.ranByName ?? row.ranByUsername }
    : null;

/** A Merge Request as last collected, and when that was. */
type Collected = {
  mergeRequest: MergeRequest | undefined;
  fetchedAt: string | null;
};

/**
 * Whether a summary was written from commits the Merge Request has since
 * moved on from. A summary newer than the collection is trusted: it read
 * GitLab itself, later than the collector did.
 */
function behind(
  row: Pick<NoteRow, "revision" | "createdAt">,
  { mergeRequest, fetchedAt }: Collected
) {
  const head = mergeRequest?.headSha;
  return (
    row.revision !== null &&
    head != null &&
    row.revision !== head &&
    (fetchedAt === null || row.createdAt.toISOString() < fetchedAt)
  );
}

/**
 * Whether a note is only read back as stored, or written now, telling
 * `progress` how far it is.
 */
type Asked =
  { generate: false } | { generate: true; progress: WritingProgress };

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
  private models: {
    at: number;
    ids: string[];
    windows: Map<string, number>;
  } | null = null;
  /** Context windows a refusal taught, by model, until the next restart. */
  private readonly learned = new Map<string, number>();
  /**
   * How many times the usual room for an answer a model needed, by model,
   * until the next restart: a model that thinks first is not asked twice
   * every time.
   */
  private readonly roomier = new Map<string, number>();
  /** Models the gateway would not stream an answer of, until the next restart. */
  private readonly unstreamed = new Set<string>();

  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly prisma: PrismaService,
    private readonly llm: LlmClient,
    private readonly jira: JiraClient,
    private readonly gitlab: GitlabClient,
    private readonly jiraLinks: JiraLinks,
    private readonly settings: SettingsService,
    private readonly dashboards: DashboardsService,
    private readonly identity: IdentityService,
    private readonly insights: InsightsService,
    private readonly clones: RepositoryClones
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
    const windows = new Map<string, number>();
    for (const model of response.data.data) {
      const tokens = reportedWindow(model);
      if (tokens !== null) windows.set(model.id, tokens);
    }
    this.models = { at: Date.now(), ids, windows };
    return ids;
  }

  /**
   * How much `model` can read at once. A refusal outranks what the gateway
   * lists, because it is what the model actually did.
   */
  private async window(model: string): Promise<ContextWindow> {
    const learned = this.learned.get(model);
    if (learned !== undefined) return { tokens: learned, source: "learned" };
    try {
      await this.listModels();
    } catch (error) {
      if (!(error instanceof IntegrationError)) throw error;
    }
    const reported = this.models?.windows.get(model);
    if (reported !== undefined) return { tokens: reported, source: "gateway" };
    const configured = this.config.integrations.llm.contextTokens;
    return configured !== null
      ? { tokens: configured, source: "configured" }
      : { tokens: ASSUMED_WINDOW_TOKENS, source: "assumed" };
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
    progress: WritingProgress,
    system: string,
    user: string,
    maxTokens = 900,
    chosen?: string
  ): Promise<{ content: string; model: string; cutShort: boolean }> {
    const model = chosen ?? (await this.model());
    const response = await this.chat(
      progress,
      model,
      [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
      maxTokens
    );
    const content = response.data.choices[0]!.message.content?.trim();
    const cutShort = response.data.choices[0]!.finish_reason === "length";
    if (!content) {
      throw new IntegrationError({
        system: "llm",
        kind: "unexpected_shape",
        message: cutShort
          ? `${model} used all the room it can be given for an answer before writing any of it, as a model that thinks first can. Try another model under Settings > AI.`
          : `${model} answered with no text. Try another model under Settings > AI.`,
      });
    }
    return { content, model, cutShort };
  }

  /**
   * One chat completion with room for the answer. When the model runs out
   * of room (a model that thinks first can spend all of it thinking), it is
   * asked again with more, up to `MOST_ANSWER_TOKENS`, and what it needed is
   * remembered for the model. When the larger request no longer fits what
   * the model can read, the answer already given stands. `progress` is told
   * each time the model is asked and what it says as it says it.
   */
  private async chat(
    progress: WritingProgress,
    model: string,
    messages: LlmMessage[],
    answerTokens: number,
    tools?: LlmTool[]
  ) {
    const remembered = this.roomier.get(model) ?? 1;
    let factor = remembered;
    let mayGrow = true;
    let cut: Awaited<ReturnType<LlmClient["chat"]>> | undefined;
    for (;;) {
      const maxTokens = Math.min(MOST_ANSWER_TOKENS, answerTokens * factor);
      let response: Awaited<ReturnType<LlmClient["chat"]>>;
      progress.asking(model);
      try {
        response = await this.watched(progress, {
          model,
          messages,
          tools,
          maxTokens,
        });
      } catch (error) {
        if (!overflow(error) || (!cut && factor === 1)) throw error;
        if (cut) return cut;
        // The room this model usually needs does not fit beside this
        // request: ask once with the usual room instead.
        factor = 1;
        mayGrow = false;
        continue;
      }
      if (factor > remembered) this.roomier.set(model, factor);
      const more = moreRoom(maxTokens);
      if (
        response.data.choices[0]!.finish_reason !== "length" ||
        !mayGrow ||
        more === null
      ) {
        return response;
      }
      cut = response;
      factor = more / answerTokens;
      progress.discard();
      progress.step(`Giving ${model} more room for its answer`);
    }
  }

  /**
   * One request to the model, streamed so `progress` hears the thinking and
   * the answer as they come. A gateway that refuses a streamed request is
   * asked the plain way, and is not asked to stream that model again until
   * a restart.
   */
  private async watched(
    progress: WritingProgress,
    request: {
      model: string;
      messages: LlmMessage[];
      tools?: LlmTool[];
      maxTokens: number;
    }
  ) {
    if (this.unstreamed.has(request.model)) return this.llm.chat(request);
    try {
      return await this.llm.chat({
        ...request,
        watch: (piece: LlmPiece) => {
          if (piece.thinking) progress.thinking(piece.thinking);
          if (piece.text) progress.text(piece.text);
        },
      });
    } catch (error) {
      // "I cannot take this request" may be about the streaming; "this is
      // too long" is not, and is for whoever sized the request.
      if (
        !(error instanceof IntegrationError) ||
        error.kind !== "unexpected_status" ||
        overflow(error)
      ) {
        throw error;
      }
      progress.discard();
      const response = await this.llm.chat(request);
      this.unstreamed.add(request.model);
      return response;
    }
  }

  // ── Notes: written once, kept until asked for again ───────────────────────

  private latestRow(kind: AiNoteKind, subject: string) {
    return this.prisma.aiNote.findFirst({
      where: { kind, subject },
      orderBy: { createdAt: "desc" },
    });
  }

  private async storedNote(
    kind: AiNoteKind,
    subject: string,
    inputHash: string,
    book: ReferenceBook
  ): Promise<AiNote | null> {
    const row = await this.latestRow(kind, subject);
    return row && toNote(row, book, row.inputHash !== inputHash);
  }

  /**
   * Has the model write a note and stores it as a new row, signed with
   * whoever's tokens teamwise is running with. The newest `keep` rows of the
   * subject stay; a briefing keeps one, a Merge Request its history.
   */
  private async writeNote(
    progress: WritingProgress,
    kind: AiNoteKind,
    subject: string,
    input: string,
    book: ReferenceBook,
    prompt: { system: string; user: string },
    options: {
      revision?: string | null;
      keep?: number;
      /** What the note is of, when that is more than the model was shown. */
      inputHash?: string;
      /** Writes the text itself, for a note that sizes its own request. */
      write?: () => Promise<{ content: string; model: string }>;
    } = {}
  ): Promise<AiNote> {
    const [{ content, model }, me] = await Promise.all([
      options.write?.() ?? this.complete(progress, prompt.system, prompt.user),
      this.me(),
    ]);
    const row = await this.prisma.aiNote.create({
      data: {
        kind,
        subject,
        model,
        content,
        inputHash: options.inputHash ?? hash(input),
        revision: options.revision ?? null,
        ranByUsername: me?.username ?? null,
        ranByName: me?.name ?? null,
      },
    });
    const dropped = await this.prisma.aiNote.findMany({
      where: { kind, subject },
      orderBy: { createdAt: "desc" },
      skip: options.keep ?? 1,
      select: { id: true },
    });
    if (dropped.length > 0) {
      await this.prisma.aiNote.deleteMany({
        where: { id: { in: dropped.map(({ id }) => id) } },
      });
    }
    return toNote(row, book, false);
  }

  /** Who is asking, by the tokens: GitLab's name for them, else Jira's. */
  private async me(): Promise<PersonRef | null> {
    const { gitlab, jira } = await this.identity.get();
    const known = gitlab.status === "ok" ? gitlab : jira;
    return known.status === "ok"
      ? { username: known.username, name: known.displayName }
      : null;
  }

  /** Everything collected that a model's text may name. */
  private async book(): Promise<ReferenceBook> {
    const [attention, environments, sprints, mergeRequests] = await Promise.all(
      [
        this.dashboards.attention(),
        this.dashboards.environments(),
        this.dashboards.sprints(),
        this.dashboards.mergeRequests(),
      ]
    );
    return referenceBook({ attention, environments, sprints, mergeRequests });
  }

  /** The state of everything as text for a model, and what it may name. */
  private async overview(): Promise<{ text: string; book: ReferenceBook }> {
    const [
      attention,
      environments,
      sprints,
      releases,
      tests,
      vulnerabilities,
      mergeRequests,
    ] = await Promise.all([
      this.dashboards.attention(),
      this.dashboards.environments(),
      this.dashboards.sprints(),
      this.dashboards.releases(),
      this.dashboards.tests(),
      this.dashboards.vulnerabilities(),
      this.dashboards.mergeRequests(),
    ]);
    return {
      text: [
        ...attentionText(attention),
        ...sprintsText(sprints),
        ...environmentsText(environments),
        ...releasesText(releases),
        ...testsText(tests),
        ...vulnerabilitiesText(vulnerabilities),
      ].join("\n"),
      book: referenceBook({ attention, environments, sprints, mergeRequests }),
    };
  }

  async briefing(options: Asked): Promise<AiNote | null> {
    if (options.generate) {
      options.progress.step("Reading what teamwise has collected");
    }
    const { text: input, book } = await this.overview();
    if (!options.generate) {
      return this.storedNote("briefing", "daily", hash(input), book);
    }
    return this.writeNote(options.progress, "briefing", "daily", input, book, {
      system: scannable(
        'Write the lead\'s briefing for today. The opening sentence names the one thing that most needs them. Then up to three groups, in this order, leaving out any that has nothing in it: "## Needs you" for what waits on the lead personally, "## At risk in the team" for work that is in trouble, and "## Waiting to be deployed or released". Leave out whatever is fine. At most 14 lines.'
      ),
      user: `Today is ${today()}.\n\n${input || "Nothing has been collected yet."}`,
    });
  }

  async sprintRisks(projectId: string, options: Asked): Promise<AiNote | null> {
    if (options.generate) {
      options.progress.step("Reading the sprint as teamwise collected it");
    }
    const sprints = await this.dashboards.sprints();
    const project = sprints.projects.find((p) => p.projectId === projectId);
    if (!project)
      throw new NotFoundException("That Project has no sprint data.");
    const input = sprintsText(sprints, { issues: true, projectId }).join("\n");
    const book = referenceBook({ sprints });
    if (!options.generate) {
      return this.storedNote("sprint_risks", projectId, hash(input), book);
    }
    const { progress } = options;
    return this.writeNote(progress, "sprint_risks", projectId, input, book, {
      system: scannable(
        'Point out what puts this sprint at risk: work that is blocked, stalled or unassigned, too much still open for the days left, one person carrying too much, due dates about to pass. The opening sentence says whether the sprint is on course and the main reason why. Then one bullet for each risk, the most serious first: the risk in bold, then the issues it concerns and why. Under each, on an indented "- " line, give one concrete next step for the lead, starting with "Next step:". No headings. If nothing looks at risk, say so in one sentence and stop. At most 12 lines.'
      ),
      user: `Today is ${today()}. Project: ${project.projectName}.\n\n${input || "No sprint data."}`,
    });
  }

  /**
   * A model's own order of one Repository's open Findings, with its reason
   * for each. It is given teamwise's figures and the beginning of each file
   * from the clone, and its order is shown beside teamwise's, never in its
   * place. It is asked for the shape risk notes have (a bold name, the
   * reason, a "Next step:" under it), so the web app takes both apart the
   * same way (`readRisks`).
   */
  async debtOrder(
    repositoryId: string,
    options: Asked
  ): Promise<AiNote | null> {
    if (options.generate) {
      options.progress.step("Reading the open Findings and their figures");
    }
    const { repository, view } =
      await this.insights.repositoryDebtOf(repositoryId);
    const open = repository.findings
      .filter((finding) => finding.state === "open")
      .slice(0, DEBT_ORDER_FILES);
    const facts = open.map(
      (finding) =>
        `- FILE ${finding.path}: ${findingFacts(finding, view.windowDays)
          .filter((fact) => !fact.startsWith("http"))
          .join(" ")}`
    );
    const input = facts.join("\n");
    const book: ReferenceBook = new Map(
      Object.entries(view.issues).map(([key, issue]) => [
        key,
        { url: issue.url, title: issue.summary },
      ])
    );
    if (!options.generate) {
      return this.storedNote("debt_order", repositoryId, hash(input), book);
    }
    if (open.length === 0) {
      throw new BadRequestException(
        "This Repository has no open Finding to put in order."
      );
    }
    const { progress } = options;
    progress.step("Reading the beginning of each file from the clone");
    // What the files hold, so the reason can be more than the figures.
    const clone = this.clones.existing(repository.gitlabPath);
    const branch = repository.code?.branch;
    const excerpts = await Promise.all(
      open.map(async (finding) => {
        if (!clone || !branch) return null;
        const text = await clone
          .read(["show", `${branch}:${finding.path}`])
          .catch(() => null);
        return text
          ? `BEGINNING OF ${finding.path}\n${text.slice(0, DEBT_ORDER_EXCERPT)}`
          : null;
      })
    );
    return this.writeNote(progress, "debt_order", repositoryId, input, book, {
      system: scannable(
        'Say which of these files to pay down first. The opening sentence says where the debt of this Repository is concentrated. Then one bullet for each file, the one most worth paying down first: its path in bold exactly as given, then why, from its figures and from what its beginning shows. Under each, on an indented "- " line, give one concrete next step for the lead, starting with "Next step:". No headings. Judge the code and its history, never the people who wrote it, and name nobody. List every file given, and no other.'
      ),
      user: [
        `Repository ${byPath(repository)}, branch ${branch ?? "unknown"}. The files, in teamwise's own order:`,
        input,
        "",
        ...excerpts.filter((excerpt) => excerpt !== null),
      ].join("\n"),
    });
  }

  /**
   * What to pass on if a Member moved on or went on leave: the Areas that
   * lean on them with who knows each next best, and the work they hold. The
   * figures are teamwise's; the model words a plan from them and judges
   * nobody.
   */
  async handover(memberId: string, options: Asked): Promise<AiNote | null> {
    if (options.generate) {
      options.progress.step("Reading which Areas and what work they hold");
    }
    const [without, sprints, mergeRequests, member] = await Promise.all([
      this.insights.knowledge(memberId),
      this.dashboards.sprints(),
      this.dashboards.mergeRequests(),
      this.prisma.member.findUnique({ where: { id: memberId } }),
    ]);
    if (!member) throw new NotFoundException("That Member no longer exists.");
    const percent = (share: number) => `${Math.round(share * 100)}%`;
    const areas = without.projects.flatMap((project) =>
      project.repositories.flatMap((repository) =>
        repository.areas.flatMap((area) => {
          const own = area.holders.find(
            (holder) => holder.memberId === memberId
          );
          if (!own || own.share < 0.05) return [];
          const others = area.holders
            .filter(
              (holder) =>
                holder.memberId !== memberId && holder.standing !== "left"
            )
            .slice(0, 3)
            .map((holder) => `${holder.name} ${percent(holder.share)}`);
          const after =
            area.standing === "orphaned"
              ? "nobody still here would know it"
              : area.standing === "single_owner"
                ? `only ${area.owner?.name ?? "one person"} would know it`
                : "others would still know it";
          return [
            `- AREA ${area.name} in ${withPath(repository)}: ${member.displayName} holds ${percent(own.share)} of what is known of it; without them ${after}. Others who know it: ${others.join(", ") || "nobody"}.`,
          ];
        })
      )
    );
    const issues = sprints.projects
      .flatMap((project) => currentIssues(project.sources))
      .filter(
        (issue) =>
          issue.memberId === memberId && issue.statusCategory !== "done"
      )
      .map(
        (issue) => `- ISSUE ${issue.key} (${issue.status}): ${issue.summary}`
      );
    const username = member.gitlabUsername;
    const changes = mergeRequests.open
      .filter((mr) => username !== null && mr.author?.username === username)
      .map((mr) => `- MERGE REQUEST ${mr.reference}: ${mr.title}`);
    const reviews = mergeRequests.open
      .filter(
        (mr) =>
          username !== null &&
          mr.reviewers.some((reviewer) => reviewer.username === username)
      )
      .map((mr) => `- REVIEWING ${mr.reference}: ${mr.title}`);
    const input = [
      `What ${member.displayName} holds:`,
      ...(areas.length > 0 ? areas : ["- No Area leans on them."]),
      ...(issues.length > 0
        ? issues
        : ["- No open issue is assigned to them."]),
      ...changes,
      ...reviews,
    ].join("\n");
    const book = referenceBook({ sprints, mergeRequests });
    if (!options.generate) {
      return this.storedNote("handover", memberId, hash(input), book);
    }
    const { progress } = options;
    return this.writeNote(progress, "handover", memberId, input, book, {
      system: scannable(
        'Write a handover plan: what would have to be passed on, and to whom, if this Member moved to other work or went on leave. The opening sentence says how much leans on them. Then under "## Knowledge to pass on", one bullet for each Area given, the one that would be left worst off first: the Area in bold, then who should learn it, taken from the others named for it, and one way to do it (pairing, reviewing their changes, a written walkthrough). Then under "## Work in hand", one bullet for each issue and Merge Request given, and who could take it. This is planning, not an assessment: say nothing about how well anyone works, and compare nobody with anybody.'
      ),
      user: input,
    });
  }

  /**
   * A guide for someone starting to work in one Area: what it is, what to
   * read first, who to ask and what has been changing. The model reads the
   * beginning of the Area's busiest files from the clone.
   */
  async onboarding(
    repositoryId: string,
    name: string,
    options: Asked
  ): Promise<AiNote | null> {
    if (options.generate) {
      options.progress.step(
        "Reading who knows the Area and what changed in it"
      );
    }
    const brief = await this.insights.areaBrief(repositoryId, name);
    const subject = `${repositoryId}:${name}`;
    const percent = (share: number) => `${Math.round(share * 100)}%`;
    const facts = [
      `Area ${name} of ${byPath(brief.repository)}: ${brief.area.files} files, ${brief.area.lines} lines.`,
      "Who still here knows it:",
      ...brief.area.holders
        .filter((holder) => holder.standing !== "left")
        .slice(0, 4)
        .map((holder) => `- ASK ${holder.name} (${percent(holder.share)})`),
      "Its busiest files:",
      ...brief.files.slice(0, 8).map((file) => {
        const fixes = file.fixes.map((fix) => fix.key);
        return `- FILE ${file.path}: ${file.lines} lines, ${file.changes} changes${fixes.length > 0 ? `, Fixes for ${fixes.join(", ")}` : ""}${file.markers > 0 ? `, ${file.markers} TODO or FIXME notes` : ""}`;
      }),
      "What changed lately, newest first:",
      ...brief.recent
        .slice(0, 15)
        .map(
          (change) => `- CHANGE ${change.at.slice(0, 10)}: ${change.subject}`
        ),
    ];
    const input = facts.join("\n");
    const book: ReferenceBook = new Map();
    if (!options.generate) {
      return this.storedNote("onboarding", subject, hash(input), book);
    }
    const { progress } = options;
    progress.step("Reading the beginning of its busiest files from the clone");
    const clone = this.clones.existing(brief.repository.gitlabPath);
    const excerpts = await Promise.all(
      brief.files.slice(0, ONBOARDING_FILES).map(async (file) => {
        const text = await clone
          ?.read(["show", `${brief.branch}:${file.path}`])
          .catch(() => null);
        return text
          ? `BEGINNING OF ${file.path}\n${text.slice(0, DEBT_ORDER_EXCERPT)}`
          : null;
      })
    );
    return this.writeNote(progress, "onboarding", subject, input, book, {
      system: scannable(
        'Write a guide for someone about to start working in this Area of the code. The opening sentence says what the Area is for, as far as its files show; if they do not show it, say so. Then, under short "## " headings: what to read first, in order, and why each; who to ask; what has been changing lately; what to be careful of, from the Fixes and notes given. Use only the files, people and changes given.'
      ),
      user: [input, "", ...excerpts.filter((excerpt) => excerpt !== null)].join(
        "\n"
      ),
    });
  }

  /** Every file a Merge Request changes, read a page at a time. */
  private async changedFiles(
    gitlabProjectId: number,
    iid: number
  ): Promise<{ files: ChangedFile[]; complete: boolean }> {
    const files: ChangedFile[] = [];
    for (let page = 1; page <= DIFF_PAGES; page++) {
      const { data } = await this.gitlab.listMergeRequestDiffs(
        gitlabProjectId,
        iid,
        { perPage: DIFF_PAGE, page }
      );
      for (const file of data) {
        files.push({
          path: file.new_path ?? file.old_path ?? "(unknown file)",
          diff: file.diff ?? "",
          state: file.new_file
            ? "added"
            : file.deleted_file
              ? "deleted"
              : "changed",
        });
      }
      if (data.length < DIFF_PAGE) return { files, complete: true };
    }
    return { files, complete: false };
  }

  /**
   * What surrounds a Merge Request's changes: the Jira issue its title or
   * branch names, its commits, and the review threads still open. Each is
   * left out when it cannot be read; the changes alone still make a review.
   */
  private async reviewSurroundings(
    gitlabProjectId: number,
    iid: number,
    mr: { title: string; source_branch: string; target_branch: string }
  ): Promise<string[]> {
    const optional = async <T>(read: () => Promise<T>): Promise<T | null> => {
      try {
        return await read();
      } catch (error) {
        if (error instanceof IntegrationError) return null;
        throw error;
      }
    };
    const key = JIRA_KEY.exec(`${mr.title} ${mr.source_branch}`)?.[0];
    const [issues, compared, discussions] = await Promise.all([
      key
        ? optional(() =>
            this.jira.searchIssues({
              jql: `key = ${key}`,
              maxResults: 1,
              fields: ["summary", "status", "issuetype", "description"],
            })
          )
        : null,
      optional(() =>
        this.gitlab.compare(gitlabProjectId, mr.target_branch, mr.source_branch)
      ),
      optional(() =>
        this.gitlab.listMergeRequestDiscussions(gitlabProjectId, iid)
      ),
    ]);

    const lines: string[] = [];
    const issue = issues?.data.issues[0];
    if (issue) {
      const { summary, status, issuetype, description } = issue.fields;
      lines.push(
        "",
        `Jira issue ${issue.key} (${issuetype?.name ?? "issue"}, ${status?.name ?? "unknown status"}): ${summary ?? ""}`,
        ...(typeof description === "string" && description.trim()
          ? [capped(description.trim(), 3_000)]
          : [])
      );
    }
    const commits = (compared?.data.commits ?? []).filter(
      (commit) => (commit.parent_ids?.length ?? 1) < 2
    );
    if (commits.length > 0) {
      lines.push(
        "",
        `Commits (${commits.length}):`,
        ...commits
          .slice(-40)
          .map((commit) => `- ${excerpt(commit.title ?? "", 160)}`)
      );
    }
    const open = (discussions?.data ?? []).filter((thread) =>
      thread.notes.some((note) => note.resolvable && !note.resolved)
    );
    if (open.length > 0) {
      lines.push("", `Review threads still open (${open.length}):`);
      for (const thread of open.slice(0, 20)) {
        const [first, ...replies] = thread.notes.filter((n) => !n.system);
        if (!first) continue;
        const at = first.position?.new_path ?? first.position?.old_path;
        const line = first.position?.new_line ?? first.position?.old_line;
        lines.push(
          `- ${first.author?.name ?? "Someone"}${at ? ` on ${at}${line ? `:${line}` : ""}` : ""}: ${excerpt(first.body ?? "", 400)}`,
          ...replies
            .slice(-3)
            .map(
              (reply) =>
                `  - ${reply.author?.name ?? "Someone"}: ${excerpt(reply.body ?? "", 300)}`
            )
        );
      }
    }
    return lines;
  }

  /**
   * The files with the most changed, as they are at the Merge Request's
   * commit, for as many as fit in `room` characters. A diff shows a few
   * lines around each change; the whole file shows what the change sits in.
   */
  private async wholeFiles(
    gitlabProjectId: number,
    revision: string | null,
    files: readonly ChangedFile[],
    room: number
  ): Promise<string[]> {
    if (!revision) return [];
    const candidates = files
      .filter((file) => file.state === "changed" && !isNoise(file.path))
      .sort((a, b) => b.diff.length - a.diff.length)
      .slice(0, WHOLE_FILES);
    const read = await Promise.all(
      candidates.map(async (file) => {
        try {
          const { data } = await this.gitlab.getFile(
            gitlabProjectId,
            file.path,
            revision
          );
          return { path: file.path, content: data.content };
        } catch (error) {
          if (error instanceof IntegrationError) return null;
          throw error;
        }
      })
    );
    const shown: string[] = [];
    let left = room;
    for (const file of read) {
      if (!file || file.content.length > Math.min(left, WHOLE_FILE_CHARS)) {
        continue;
      }
      left -= file.content.length;
      shown.push(`### ${file.path} (whole file)\n${file.content}`);
    }
    return shown;
  }

  async mergeRequestSummary(
    gitlabProjectId: number,
    iid: number,
    options: { regenerate: boolean },
    progress: WritingProgress
  ): Promise<AiNote> {
    progress.step("Reading the Merge Request and its changes from GitLab");
    const [mr, changed] = await Promise.all([
      this.gitlab.getMergeRequest(gitlabProjectId, iid),
      this.changedFiles(gitlabProjectId, iid),
    ]);
    const reference = mergeRequestReference(mr.data.web_url, iid);
    const header = [
      `Merge Request ${reference}: ${mr.data.title}`,
      `By ${mr.data.author?.name ?? "unknown"}, ${mr.data.source_branch} into ${mr.data.target_branch}.`,
      mr.data.description
        ? `Description:\n${capped(mr.data.description, 6_000)}`
        : "No description.",
    ];
    // What the summary is of: the changes in full, whatever part of them a
    // model is shown. A larger or smaller model does not make it another
    // Merge Request.
    const inputHash = hash(
      [
        ...header,
        ...changed.files.map((file) => `${file.path}\n${file.diff}`),
      ].join("\n")
    );

    const book = await this.book();
    const revision = mr.data.sha ?? null;
    if (!options.regenerate) {
      const latest = await this.latestRow("merge_request_summary", reference);
      if (latest && latest.inputHash === inputHash) {
        // The same changes under a new commit, as after a rebase: the summary
        // still holds, so it is moved to the commit instead of written again.
        const row =
          latest.revision === revision
            ? latest
            : await this.prisma.aiNote.update({
                where: { id: latest.id },
                data: { revision },
              });
        return toNote(row, book, false);
      }
    }

    progress.step("Reading its Jira issue, its commits and the open threads");
    const surroundings = await this.reviewSurroundings(
      gitlabProjectId,
      iid,
      mr.data
    );
    const system = scannable(
      'Review this Merge Request for a lead who has two minutes. The opening sentence says what it does and why. Then three groups: "## What changes", in three to five bullets that follow the change across files (what calls what, which type or contract moved and who uses it) instead of listing files one by one; "## Look closely at" for what deserves a careful read (risky logic, a caller that was not updated, missing tests, anything that does not match the Jira issue or the description), naming files and functions in backticks; and, only when there are any, "## Still open" for the review threads nobody has resolved. Whole files are context for the changes, not changes themselves. Say plainly when you were shown only part of the changes.'
    );
    const fitted = async (inputChars: number) => {
      const fixed = [...header, ...surroundings].join("\n").length;
      const diffs = fitDiffs(
        changed.files,
        Math.max(2_000, inputChars - fixed)
      );
      const whole = diffs.whole
        ? await this.wholeFiles(
            gitlabProjectId,
            revision,
            changed.files,
            inputChars - fixed - diffs.used
          )
        : [];
      return [
        ...header,
        ...surroundings,
        "",
        `Changed files (${changed.files.length}${changed.complete ? "" : " or more"}):`,
        ...diffs.shown,
        ...(diffs.left.length > 0
          ? [`Also changed, not shown: ${diffs.left.join(", ")}`]
          : []),
        ...(diffs.whole
          ? []
          : [
              "Only part of the changes is shown above: they are longer than this model can read at once.",
            ]),
        ...(whole.length > 0
          ? ["", "Changed files as they now are, for context:", ...whole]
          : []),
      ].join("\n");
    };

    return this.writeNote(
      progress,
      "merge_request_summary",
      reference,
      "",
      book,
      { system, user: "" },
      {
        revision,
        keep: SUMMARY_RUNS_KEPT,
        inputHash,
        write: () => this.sized(progress, system, fitted),
      }
    );
  }

  /**
   * Has the chosen model write from material fitted to its context window.
   * When the gateway refuses the request as too long, the window is taken
   * from the refusal, remembered for the model, and the material fitted
   * again. An answer that still ran out of room after `chat` gave it more
   * says so.
   */
  private async sized(
    progress: WritingProgress,
    system: string,
    fitted: (inputChars: number) => Promise<string>
  ): Promise<{ content: string; model: string }> {
    const model = await this.model();
    let window = await this.window(model);
    for (let refit = 0; ; refit++) {
      const budget = reviewBudget(window.tokens);
      progress.step(
        refit === 0
          ? `Fitting the changes to what ${model} can read at once`
          : `${model} could not read that much; fitting the changes again`
      );
      const user = await fitted(budget.inputChars);
      try {
        const answer = await this.complete(
          progress,
          system,
          user,
          budget.answerTokens,
          model
        );
        return {
          model,
          content: answer.cutShort
            ? `${answer.content}\n\n- **Cut short:** ${model} ran out of room for its answer, so the end is missing.`
            : answer.content,
        };
      } catch (error) {
        const refused = overflow(error);
        if (!refused || refit >= REFITS) throw error;
        window = { tokens: shrunk(window.tokens, refused), source: "learned" };
        this.learned.set(model, window.tokens);
      }
    }
  }

  /** Every Merge Request collected, by reference, and when that was. */
  private async collectedMergeRequests() {
    const view = await this.dashboards.mergeRequests();
    return {
      view,
      byReference: new Map(
        [...view.open, ...view.merged].map((mr) => [mr.reference, mr])
      ),
      fetchedAt: view.freshness[0]?.fetchedAt ?? null,
    };
  }

  /**
   * Every summary kept of one Merge Request, the newest first, each marked
   * when the Merge Request has commits it was not written from. Reading
   * never calls the model.
   */
  async mergeRequestSummaryRuns(
    gitlabProjectId: number,
    iid: number
  ): Promise<AiNote[]> {
    const { view, fetchedAt } = await this.collectedMergeRequests();
    const mergeRequest = [...view.open, ...view.merged].find(
      (mr) => mr.gitlabProjectId === gitlabProjectId && mr.iid === iid
    );
    // One that was never collected (closed, or merged long ago) is still
    // found under the name GitLab gives it.
    const reference =
      mergeRequest?.reference ??
      mergeRequestReference(
        (await this.gitlab.getMergeRequest(gitlabProjectId, iid)).data.web_url,
        iid
      );
    const rows = await this.prisma.aiNote.findMany({
      where: { kind: "merge_request_summary", subject: reference },
      orderBy: { createdAt: "desc" },
    });
    if (rows.length === 0) return [];
    const book = referenceBook({ mergeRequests: view });
    return rows.map((row) =>
      toNote(row, book, behind(row, { mergeRequest, fetchedAt }))
    );
  }

  /** Which Merge Requests have a summary, how many, and the latest of each. */
  async mergeRequestSummaryStates(): Promise<MergeRequestSummaryState[]> {
    const [rows, { byReference, fetchedAt }] = await Promise.all([
      this.prisma.aiNote.findMany({
        where: { kind: "merge_request_summary" },
        orderBy: { createdAt: "desc" },
        omit: { content: true },
      }),
      this.collectedMergeRequests(),
    ]);
    const states = new Map<string, MergeRequestSummaryState>();
    for (const row of rows) {
      const state = states.get(row.subject);
      if (state) {
        state.runs += 1;
        continue;
      }
      states.set(row.subject, {
        reference: row.subject,
        runs: 1,
        latest: {
          model: row.model,
          createdAt: row.createdAt.toISOString(),
          ranBy: ranBy(row),
          outdated: behind(row, {
            mergeRequest: byReference.get(row.subject),
            fetchedAt,
          }),
        },
      });
    }
    return [...states.values()];
  }

  // ── Drafts ────────────────────────────────────────────────────────────────

  async draftComment(
    target: ActionTarget,
    intent: string,
    progress: WritingProgress
  ): Promise<DraftComment> {
    let about: string;
    progress.step(
      target.type === "jira_issue"
        ? "Reading the issue and its latest comments from Jira"
        : "Reading the Merge Request from GitLab"
    );
    if (target.type === "jira_issue") {
      const [found, comments, { placeholders }] = await Promise.all([
        this.jira.searchIssues({
          jql: `key in (${target.issueKey})`,
          maxResults: 1,
        }),
        this.jira.listComments(target.issueKey, { maxResults: 5 }),
        this.settings.get(),
      ]);
      const issue = found.data.issues[0];
      if (!issue) {
        throw new NotFoundException(`Jira has no issue ${target.issueKey}.`);
      }
      about = [
        `Jira issue ${issue.key}: ${issue.fields.summary ?? ""}`,
        `Status ${issue.fields.status?.name ?? "unknown"}, assigned to ${holderName(issue.fields.assignee, placeholders) ?? "nobody"}.`,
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
      progress,
      // A draft goes into a text box and then to Jira or GitLab, which do
      // not share a markup, so it is plain sentences.
      `${RULES}\n\nDraft a comment the lead will read, edit and post themselves. Write it in the first person as the lead, direct and courteous, a few sentences at most. Reply with the comment text only, as plain sentences: no Markdown, no preamble, no quotation marks, no sign-off.`,
      `${about}\n\nThe comment should get this across: ${intent}`,
      400
    );
    return { body: content, model };
  }

  /**
   * Words a Jira issue for a Finding from the facts teamwise worked out.
   * Like a draft comment it goes into a text box for the lead to edit and
   * send, so it is plain sentences.
   */
  async draftFindingIssue(
    facts: string[],
    progress: WritingProgress
  ): Promise<FindingIssueDraft> {
    const { content, model } = await this.complete(
      progress,
      `${RULES}\n\nWrite a Jira issue the lead will read, edit and file themselves, asking for the technical debt in one file to be paid down. Say what the figures suggest is wrong and what would count as done, without inventing a cause the figures do not show. Reply with the title on the first line, an empty line, then the description as plain sentences: no Markdown, no preamble.`,
      `Write the Jira issue for this Finding:\n${facts.join("\n")}`,
      500
    );
    const [first = "", ...rest] = content.split("\n");
    return {
      summary: first.replace(/^(title|summary)\s*:\s*/i, "").slice(0, 255),
      description: rest.join("\n").trim(),
      model,
    };
  }

  // ── Questions ─────────────────────────────────────────────────────────────

  /** `book` gains whatever a lookup finds beyond what is collected. */
  private tools(
    book: ReferenceBook
  ): Record<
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
          "Each Repository's Environments with pipeline results, and the Gap along each Deployment Path including the commits waiting.",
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
          "Releases per Repository, unreleased commits, Jira versions, and dated events behind and ahead (Deployments, merges down, sprint dates, due dates).",
        run: async () =>
          [
            ...releasesText(await d.releases()),
            ...timelineText(await d.timeline(), today()),
          ].join("\n"),
      },
      get_tests: {
        label: "Tests and coverage",
        description:
          "Per Repository: how many tests ran, passed, failed and were skipped, the suites and their times, the failed and slowest tests, pipeline duration and coverage.",
        run: async () => testsText(await d.tests(), { cases: true }).join("\n"),
      },
      get_vulnerabilities: {
        label: "Vulnerabilities",
        description:
          "Open, resolved and dismissed dependency vulnerabilities per Repository and Package.",
        run: async () =>
          vulnerabilitiesText(await d.vulnerabilities()).join("\n"),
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
          const [found, { placeholders }] = await Promise.all([
            this.jira.searchIssues({ jql, maxResults: 20 }),
            this.settings.get(),
          ]);
          for (const issue of found.data.issues) {
            if (!book.has(issue.key)) {
              book.set(issue.key, {
                url: this.jiraLinks.issue(issue.key),
                title: issue.fields.summary ?? null,
              });
            }
          }
          return [
            `${found.data.total} issues match; showing ${found.data.issues.length}.`,
            ...found.data.issues.map(
              (issue) =>
                `- ${issue.key} [${issue.fields.status?.name ?? "?"}] ${issue.fields.summary ?? ""} (${holderName(issue.fields.assignee, placeholders) ?? "unassigned"})`
            ),
          ].join("\n");
        },
      },
    };
  }

  async ask(
    messages: AskMessage[],
    progress: WritingProgress
  ): Promise<AskAnswer> {
    progress.step("Reading what teamwise has collected");
    const model = await this.model();
    const { text: overview, book } = await this.overview();
    const tools = this.tools(book);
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
        content: `${scannable("Answer the lead's question. The opening sentence is the answer itself; add bullets after it only for the detail that supports it, and stop at the sentence when it is enough. An overview follows; call a tool when you need the details behind it.")}\n\nToday is ${today()}.\n\n${overview}`,
      },
      ...messages.map((message): LlmMessage =>
        message.role === "user"
          ? { role: "user", content: message.content }
          : { role: "assistant", content: message.content }
      ),
    ];
    const consulted: string[] = [];

    for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
      const response = await this.chat(
        progress,
        model,
        conversation,
        1200,
        // On the last round no tools are offered, which forces an answer.
        round < MAX_TOOL_ROUNDS ? offered : undefined
      );
      const { message, finish_reason: finish } = response.data.choices[0]!;
      const calls = message.tool_calls ?? [];
      if (calls.length === 0) {
        const content =
          message.content?.trim() ||
          (finish === "length"
            ? `${model} used all the room it can be given for an answer before writing any of it. Try a narrower question, or another model under Settings > AI.`
            : "The model gave no answer. Try rephrasing the question.");
        return {
          content,
          references: referencesIn(content, book),
          model,
          consulted,
        };
      }
      // What it wrote beside asking for data is not the answer.
      progress.discard();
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
          progress.step(`Looking at ${tool.label}`);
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
      references: [],
      model,
      consulted,
    };
  }
}
