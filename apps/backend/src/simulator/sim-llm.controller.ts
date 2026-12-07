import {
  Body,
  Controller,
  Get,
  HttpException,
  HttpStatus,
  Inject,
  Optional,
  Post,
  Res,
  UseGuards,
} from "@nestjs/common";
import type { FastifyReply } from "fastify";

import type { AppConfig } from "../config/config";
import { APP_CONFIG } from "../config/config.module";
import {
  SIM_LLM_MODELS,
  SIM_LLM_THINKING,
  SIM_LLM_UNSTREAMED,
  SIM_LLM_WINDOWS,
} from "./fixtures/world";
import { SimTokenGuard } from "./sim-token.guard";

type ChatBody = {
  model?: string;
  max_tokens?: number;
  stream?: boolean;
  messages?: Array<{ role: string; content?: string | null }>;
  tools?: Array<{ function?: { name?: string } }>;
};

/** How long the simulator waits between two pieces of a streamed answer. */
const PACE_MS = 45;
/** What a simulated model that thinks first thinks, a piece at a time. */
const THOUGHTS = [
  "The lead wants the bottom line first, ",
  "so the opening sentence has to carry it. ",
  "Going through what teamwise sent: ",
  "the lines that say something is wrong come first, ",
  "then whatever is only waiting. ",
  "Nothing here may be invented, ",
  "so anything the context does not say is left out. ",
  "Grouping what is left under the headings asked for. ",
];

const pause = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

/** A text in pieces of a few words, the way a model's answer arrives. */
function inPieces(text: string): string[] {
  return text.match(/(?:\s*\S+){1,3}\s*/g) ?? (text ? [text] : []);
}

type Answer = { message: Record<string, unknown>; finish: string };

const listLines = (text: string) =>
  text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.startsWith("- "));

const capitalised = (text: string) =>
  text.charAt(0).toUpperCase() + text.slice(1);

/** An attention line: "- [do first; team, blocked issue] ATLAS-151 ...". */
const ATTENTION = /^- \[[^;\]]+; (personal|team), ([^\]]+)\] (.+)$/;
/** A sprint's trouble: "- blocked: ATLAS-151, ATLAS-149". */
const SPRINT_TROUBLE = /^- (blocked|stalled|unassigned)[^:]*: (.+)$/;

const matches = (lines: string[], pattern: RegExp) =>
  lines.flatMap((line) => {
    const match = pattern.exec(line);
    return match ? [match] : [];
  });

/**
 * A little of the context, laid out the way the request asks a real model
 * to lay out its answer, so each screen shows the shape it will have to
 * draw: groups under headings for a briefing, a next step under each risk
 * for risk notes, otherwise a plain list. Nothing here is a judgement.
 */
function echoed(system: string, context: string): string[] {
  const lines = listLines(context);

  // An order of files: the simulator cannot judge, so it moves the last one
  // given to the front, which shows a model's order differing from teamwise's.
  if (system.includes("pay down first")) {
    const files = matches(lines, /^- FILE (\S+): (.+)$/);
    if (files.length > 0) {
      return [files.at(-1)!, ...files.slice(0, -1)].flatMap(
        ([, path, facts]) => [
          `- **${path}:** ${facts!.split(". ").slice(0, 2).join(". ").replace(/\.$/, "")}.`,
          "  - Next step: the real gateway would suggest one here.",
        ]
      );
    }
  }

  if (system.includes('"Next step:"')) {
    const troubles = matches(lines, SPRINT_TROUBLE).slice(0, 4);
    if (troubles.length > 0) {
      return troubles.flatMap(([, trouble, issues]) => [
        `- **${capitalised(trouble!)}:** ${issues}`,
        "  - Next step: the real gateway would suggest one here.",
      ]);
    }
  }

  if (system.includes('"## Needs you"')) {
    const items = matches(lines, ATTENTION);
    const group = (heading: string, scope: string) => {
      const bullets = items
        .filter(([, itemScope]) => itemScope === scope)
        .slice(0, 3)
        .map(([, , kind, rest]) => `- **${capitalised(kind!)}:** ${rest}`);
      return bullets.length > 0 ? [`## ${heading}`, ...bullets] : [];
    };
    const groups = [
      ...group("Needs you", "personal"),
      ...group("At risk in the team", "team"),
    ];
    if (groups.length > 0) return groups;
  }

  const first = lines
    .slice(0, 5)
    .map((line) => line.replace(/^- \[([^\]]+)\] /, "- **$1:** "));
  return first.length > 0 ? ["## The context began with", ...first] : [];
}

/**
 * Simulated OpenAI-compatible LLM gateway. It cannot think: it shows that
 * the request reached a model and echoes a little of what it was sent, and
 * it asks for one tool call first so the tool loop is exercised. Asked to
 * stream, it sends the same answer a few words at a time, with a model that
 * thinks first thinking aloud before it.
 */
@Controller("sim/llm/v1")
@UseGuards(new SimTokenGuard("llm"))
export class SimLlmController {
  /** Only the app someone is looking at paces an answer; tests do not wait. */
  private readonly paceMs: number;

  constructor(@Optional() @Inject(APP_CONFIG) config?: AppConfig) {
    this.paceMs = config && config.app.nodeEnv !== "test" ? PACE_MS : 0;
  }

  @Get("models")
  models() {
    return { object: "list", data: SIM_LLM_MODELS };
  }

  @Post("chat/completions")
  async chat(@Body() body: ChatBody, @Res() reply: FastifyReply) {
    const model = body.model ?? SIM_LLM_MODELS[0]!.id;
    // Not every model behind a gateway can be watched while it writes.
    if (body.stream && SIM_LLM_UNSTREAMED.has(model)) {
      throw new HttpException(
        {
          error: {
            message: `Streaming is not supported for ${model}.`,
            type: "invalid_request_error",
            code: "unsupported_parameter",
          },
        },
        HttpStatus.BAD_REQUEST
      );
    }
    // A refusal is thrown before anything is sent, streamed or not.
    const { message, finish } = this.answer(body, model);
    const envelope = {
      id: `chatcmpl-sim-${Date.now()}`,
      created: Math.floor(Date.now() / 1000),
      model,
    };
    if (!body.stream) {
      return reply.status(200).send({
        ...envelope,
        object: "chat.completion",
        choices: [{ index: 0, finish_reason: finish, message }],
        usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
      });
    }

    reply.raw.writeHead(200, {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-cache",
      connection: "keep-alive",
    });
    const send = async (delta: Record<string, unknown>, ended?: string) => {
      reply.raw.write(
        `data: ${JSON.stringify({
          ...envelope,
          object: "chat.completion.chunk",
          choices: [{ index: 0, delta, finish_reason: ended ?? null }],
        })}\n\n`
      );
      if (this.paceMs > 0) await pause(this.paceMs);
    };
    await send({ role: "assistant" });
    const thoughts = SIM_LLM_THINKING[model] !== undefined ? THOUGHTS : [];
    for (const thought of thoughts) {
      if (reply.raw.destroyed) return;
      await send({ reasoning_content: thought });
    }
    const content = typeof message.content === "string" ? message.content : "";
    for (const piece of inPieces(content)) {
      if (reply.raw.destroyed) return;
      await send({ content: piece });
    }
    if (Array.isArray(message.tool_calls)) {
      await send({
        tool_calls: (message.tool_calls as Array<Record<string, unknown>>).map(
          (call, index) => ({ index, ...call })
        ),
      });
    }
    await send({}, finish);
    reply.raw.end("data: [DONE]\n\n");
  }

  /** What the model says to a request, or the refusal a gateway throws. */
  private answer(body: ChatBody, model: string): Answer {
    const messages = body.messages ?? [];
    const toolResults = messages.filter((message) => message.role === "tool");

    // A real gateway refuses what its model cannot read at once, in these
    // words; teamwise learns the model's context window from them.
    const window = SIM_LLM_WINDOWS[model];
    const asked =
      Math.ceil(
        messages.reduce((sum, { content }) => sum + (content?.length ?? 0), 0) /
          4
      ) + (body.max_tokens ?? 0);
    if (window !== undefined && asked > window) {
      throw new HttpException(
        {
          error: {
            message: `This model's maximum context length is ${window} tokens. However, you requested ${asked} tokens. Please reduce the length of the messages or completion.`,
            type: "invalid_request_error",
            code: "context_length_exceeded",
          },
        },
        HttpStatus.BAD_REQUEST
      );
    }
    const firstTool = body.tools?.[0]?.function?.name;

    const reply = (message: Record<string, unknown>, finish: string) => ({
      message,
      finish,
    });

    // A model that thinks first spends the room for its answer on that, and
    // is stopped with nothing written when the room runs out.
    const thinking = SIM_LLM_THINKING[model];
    if (
      thinking !== undefined &&
      body.max_tokens !== undefined &&
      body.max_tokens <= thinking
    ) {
      return reply(
        {
          role: "assistant",
          content: "",
          reasoning_content: "(Simulated thinking that used all the room.)",
        },
        "length"
      );
    }

    if (firstTool && toolResults.length === 0) {
      return reply(
        {
          role: "assistant",
          content: null,
          tool_calls: [
            {
              id: "call_sim_1",
              type: "function",
              function: { name: firstTool, arguments: "{}" },
            },
          ],
        },
        "tool_calls"
      );
    }

    // A draft is put straight into a text box, so it should read like one.
    const lastUser = messages.findLast((message) => message.role === "user");
    const intent = /The comment should get this across: ([\s\S]+)$/.exec(
      lastUser?.content ?? ""
    )?.[1];
    if (intent) {
      return reply(
        {
          role: "assistant",
          content: `(Simulated draft) ${intent.trim()}`,
        },
        "stop"
      );
    }

    // So is an issue: a title, an empty line, then its description.
    const finding = /Write the Jira issue for this Finding:\n([\s\S]+)$/.exec(
      lastUser?.content ?? ""
    )?.[1];
    if (finding) {
      const [first = "", ...others] = finding.trim().split("\n");
      return reply(
        {
          role: "assistant",
          content: [
            `(Simulated draft) Pay down ${first.split(" ")[0]}`,
            "",
            `(Simulated draft) ${[first, ...others].join(" ")}`,
          ].join("\n"),
        },
        "stop"
      );
    }

    const context = messages
      .filter((message) => message.role !== "system")
      .map((message) => message.content ?? "")
      .join("\n");
    const system = messages
      .filter((message) => message.role === "system")
      .map((message) => message.content ?? "")
      .join("\n");
    const arranged = echoed(system, context);
    const content = [
      [
        `Simulated answer from ${model}: the real gateway would write this from the ${context.length} characters of context teamwise sent it.`,
        ...(toolResults.length > 0
          ? [`It looked up ${toolResults.length} data set(s) first.`]
          : []),
      ].join(" "),
      ...(arranged.length > 0 ? ["", ...arranged] : []),
    ].join("\n");
    return reply({ role: "assistant", content }, "stop");
  }
}
