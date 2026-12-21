// A scripted `pi --mode rpc`, for tests. It answers a prompt with recorded record shapes; for a
// prompt with "approval" it first asks Agent Hub's approval dialog about a write outside the folder.
import { createChannel } from "../../../../../src/server/engine/channel.ts";
import type { PiProcess, PiRecord, PiStarter } from "../../../../../src/server/engine/pi/process.ts";

export interface PiScript {
  // Ends the record stream at once, as a pi that crashes at start.
  readonly crash?: boolean;
  readonly outside?: string;
  // Replaces the answer to a prompt.
  readonly reply?: (prompt: string, send: (record: PiRecord) => void) => void;
}

export interface Started {
  readonly commands: string[][];
  readonly sent: PiRecord[];
  readonly environments?: Readonly<Record<string, string>>[];
}

export function scriptedPi(script: PiScript = {}, started: Started = { commands: [], sent: [] }): PiStarter {
  return (command, options) => {
    started.commands.push([...command]);
    started.environments?.push(options.environment);
    const out = createChannel<PiRecord>();
    let waiting: ((record: PiRecord) => void) | null = null;
    const answer = (prompt: string): void => {
      if (script.reply !== undefined) {
        script.reply(prompt, (record) => {
          out.push(record);
        });
        return;
      }
      const finish = (): void => {
        out.push({ type: "message_update", assistantMessageEvent: { type: "text_delta", delta: "Ready" } });
        out.push({
          type: "message_end",
          message: {
            role: "assistant",
            content: [{ type: "text", text: "Ready" }],
            usage: { input: 3, output: 1 },
          },
        });
        out.push({ type: "agent_end", messages: [{ role: "assistant", stopReason: "stop" }] });
      };
      if (!prompt.includes("approval")) {
        finish();
        return;
      }
      waiting = (response) => {
        out.push({
          type: "tool_execution_end",
          toolCallId: "t1",
          isError: response["confirmed"] !== true,
          result: { content: "ok" },
        });
        finish();
      };
      out.push({
        type: "extension_ui_request",
        id: "d1",
        method: "confirm",
        title: "agenthub-approval",
        message: JSON.stringify({
          toolName: "write",
          toolCallId: "t1",
          input: { path: script.outside ?? "/elsewhere/exam.pdf" },
        }),
      });
    };
    if (script.crash === true)
      queueMicrotask(() => {
        out.close();
      });
    const pi: PiProcess = {
      send: (record) => {
        started.sent.push(record);
        if (record["type"] === "prompt") answer(String(record["message"]));
        if (record["type"] === "get_commands") {
          out.push({
            type: "response",
            id: record["id"],
            success: true,
            data: { commands: [{ name: "agenthub-login" }] },
          });
        }
        if (record["type"] === "get_state")
          out.push({ type: "response", id: record["id"], success: true, data: {} });
        if (record["type"] === "extension_ui_response" && waiting !== null) {
          const next = waiting;
          waiting = null;
          next(record);
        }
      },
      records: out.values,
      close: () => {
        out.close();
        return Promise.resolve();
      },
      stderrTail: () => "",
    };
    return pi;
  };
}
