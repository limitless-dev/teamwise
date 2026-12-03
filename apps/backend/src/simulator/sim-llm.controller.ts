import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  UseGuards,
} from "@nestjs/common";

import { SIM_LLM_MODELS } from "./fixtures/world";
import { SimTokenGuard } from "./sim-token.guard";

type ChatBody = {
  model?: string;
  messages?: Array<{ role: string; content?: string | null }>;
  tools?: Array<{ function?: { name?: string } }>;
};

const firstLines = (text: string, count: number) =>
  text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.startsWith("- "))
    .slice(0, count);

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
    const firstTool = body.tools?.[0]?.function?.name;

    const reply = (message: Record<string, unknown>, finish: string) => ({
      id: `chatcmpl-sim-${Date.now()}`,
      object: "chat.completion",
      created: Math.floor(Date.now() / 1000),
      model,
      choices: [{ index: 0, finish_reason: finish, message }],
      usage: { prompt_tokens: 0, completion_tokens: 0, total_tokens: 0 },
    });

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

    const context = messages
      .filter((message) => message.role !== "system")
      .map((message) => message.content ?? "")
      .join("\n");
    const echoed = firstLines(context, 5);
    const content = [
      `Simulated answer from ${model}. The real gateway would write this from the ${context.length} characters of context teamwise sent it.`,
      ...(toolResults.length > 0
        ? [`It looked up ${toolResults.length} data set(s) first.`]
        : []),
      ...(echoed.length > 0 ? ["", "The context began with:", ...echoed] : []),
    ].join("\n");
    return reply({ role: "assistant", content }, "stop");
  }
}
