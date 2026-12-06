import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpException,
  HttpStatus,
  Post,
  UseGuards,
} from "@nestjs/common";

import {
  SIM_LLM_MODELS,
  SIM_LLM_THINKING,
  SIM_LLM_WINDOWS,
} from "./fixtures/world";
import { SimTokenGuard } from "./sim-token.guard";

type ChatBody = {
  model?: string;
  max_tokens?: number;
  messages?: Array<{ role: string; content?: string | null }>;
  tools?: Array<{ function?: { name?: string } }>;
};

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
 * it asks for one tool call first so the tool loop is exercised.
 */
@Controller("sim/llm/v1")
@UseGuards(new SimTokenGuard("llm"))
export class SimLlmController {
  @Get("models")
  models() {
    return { object: "list", data: SIM_LLM_MODELS };
  }

  @Post("chat/completions")
  @HttpCode(200)
  chat(@Body() body: ChatBody) {
    const messages = body.messages ?? [];
    const model = body.model ?? SIM_LLM_MODELS[0]!.id;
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
      id: `chatcmpl-sim-${Date.now()}`,
      object: "chat.completion",
      created: Math.floor(Date.now() / 1000),
      model,
      choices: [{ index: 0, finish_reason: finish, message }],
      usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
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
