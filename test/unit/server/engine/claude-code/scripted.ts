// A scripted Agent SDK `query`, for tests: it yields recorded message shapes, and for a prompt with
// "approval" it asks `canUseTool` about a write outside the folder first.
import type { AccountInfo, Options, SDKMessage, SDKUserMessage } from "@anthropic-ai/claude-agent-sdk";
import type { QueryFunction } from "../../../../../src/server/engine/claude-code/turn.ts";

export interface ScriptOptions {
  readonly account?: AccountInfo;
  readonly outside?: string;
}

export function message(value: Record<string, unknown>): SDKMessage {
  return value as unknown as SDKMessage;
}

// What the prompt stream sent, in order: a refused account sends nothing.
export interface Sent {
  readonly prompts: string[];
}

async function firstPrompt(input: AsyncIterable<SDKUserMessage>): Promise<string | null> {
  for await (const value of input) {
    const content = value.message.content;
    return typeof content === "string" ? content : "";
  }
  return null;
}

export function scriptedQuery(
  script: ScriptOptions = {},
  seen: Options[] = [],
  sent: Sent = { prompts: [] },
): QueryFunction {
  return ({ prompt: input, options }) => {
    seen.push(options);
    const session = options.resume ?? `s-${crypto.randomUUID().slice(0, 6)}`;
    const stream = (async function* (): AsyncGenerator<SDKMessage> {
      const prompt = await firstPrompt(input);
      if (prompt === null) return;
      sent.prompts.push(prompt);
      yield message({
        type: "system",
        subtype: "init",
        session_id: session,
        apiKeySource: "/login managed key",
      });
      if (prompt.includes("approval")) {
        const decision = await options.canUseTool?.(
          "Write",
          { file_path: script.outside ?? "/elsewhere/exam.pdf" },
          { signal: new AbortController().signal, toolUseID: "t1" } as never,
        );
        yield message({
          type: "user",
          parent_tool_use_id: null,
          session_id: session,
          message: {
            role: "user",
            content: [
              {
                type: "tool_result",
                tool_use_id: "t1",
                is_error: decision?.behavior !== "allow",
                content: "ok",
              },
            ],
          },
        });
      }
      yield message({
        type: "stream_event",
        parent_tool_use_id: null,
        session_id: session,
        event: { type: "content_block_delta", index: 0, delta: { type: "text_delta", text: "Ready" } },
      });
      yield message({
        type: "assistant",
        parent_tool_use_id: null,
        session_id: session,
        uuid: "m1",
        message: { content: [{ type: "text", text: "Ready" }] },
      });
      yield message({
        type: "result",
        subtype: "success",
        is_error: false,
        result: "Ready",
        session_id: session,
        usage: { input_tokens: 3, output_tokens: 1 },
      });
    })();
    const account = script.account ?? { apiProvider: "firstParty", apiKeySource: "/login managed key" };
    return Object.assign(stream, { accountInfo: () => Promise.resolve(account) });
  };
}
