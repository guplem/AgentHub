// Turns the Agent SDK's messages into engine events. Pure, so recorded streams can test it.
// Adapted from Eva (guplem/eva, MIT).
import type { AccountInfo, SDKMessage } from "@anthropic-ai/claude-agent-sdk";
import type { EngineEvent, EngineLimit, TurnUsage } from "../../../shared/engine-events.ts";
import { limitOf, untilSeconds } from "../limits.ts";
import { describeTool } from "./tools.ts";

// The keys that a Console login or the person's own API key give. A Claude subscription has none.
const keySources = new Set(["ANTHROPIC_API_KEY", "apiKeyHelper", "/login managed key"]);

// Why the turn may not run on this account, or null. Anthropic's terms do not let a third-party
// program use a Claude subscription: only an API key, or a cloud provider (Bedrock, Vertex,
// Foundry, a gateway), whose login is the person's own.
export function accountRefusal(info: AccountInfo): string | null {
  if (info.apiProvider !== undefined && info.apiProvider !== "firstParty") return null;
  return info.apiKeySource !== undefined && keySources.has(info.apiKeySource) ? null : subscriptionRefused;
}

export const subscriptionRefused =
  "Agent Hub can use Claude only with an Anthropic Console account, billed by use. Log in again with that account.";
const loginFailed = "The Claude login no longer works. Log in again.";
const limitLines = {
  wait: "Claude reached its usage limit. Try again later.",
  credit: "The Anthropic account has no credit left.",
} as const;

// A failed end in plain words; the program's own words follow for help.
function plainEnd(subtype: string, errors: readonly string[]): string {
  const words = errors.join("; ").slice(0, 300);
  const line =
    subtype === "error_max_turns" || subtype === "error_max_budget_usd"
      ? "Claude stopped because the task grew too long. Ask again in smaller steps."
      : "Claude stopped before it finished. Try again.";
  return words === "" ? line : `${line} (${words})`;
}

export interface MapOptions {
  readonly folder: string;
  readonly platform?: NodeJS.Platform;
}

function outputText(content: unknown): string {
  if (typeof content === "string") return content.slice(0, 2000);
  if (!Array.isArray(content)) return "";
  return content
    .map((block: unknown) =>
      typeof block === "object" && block !== null && "text" in block && typeof block.text === "string"
        ? block.text
        : "",
    )
    .join("\n")
    .slice(0, 2000);
}

function usageOf(usage: { input_tokens?: number | null; output_tokens?: number | null }): TurnUsage {
  return { inputTokens: usage.input_tokens ?? 0, outputTokens: usage.output_tokens ?? 0 };
}

// Maps one stream. It ends with exactly one end event when the stream holds a result; a stream
// that ends with none leaves the end to `runGuardedTurn`.
export async function* mapSdkMessages(
  messages: AsyncIterable<SDKMessage>,
  options: MapOptions,
): AsyncGenerator<EngineEvent> {
  let session: string | null = null;
  let authFailed = false;
  let limit: EngineLimit | null = null;
  for await (const message of messages) {
    if (session === null && "session_id" in message && typeof message.session_id === "string") {
      session = message.session_id;
      yield { kind: "session_started", engineSessionId: session };
    }
    switch (message.type) {
      case "assistant": {
        if (message.parent_tool_use_id !== null) break;
        if (message.error === "authentication_failed") authFailed = true;
        if (message.error === "billing_error") limit = { kind: "credit" };
        if (message.error === "rate_limit") limit ??= { kind: "wait" };
        for (const block of message.message.content) {
          if (block.type === "text" && block.text !== "") {
            yield { kind: "text", text: block.text, messageId: message.uuid };
          } else if (block.type === "tool_use") {
            const input = (block.input ?? {}) as Record<string, unknown>;
            const action = describeTool(block.name, input, options.folder, options.platform);
            yield {
              kind: "tool_started",
              toolUseId: block.id,
              name: block.name,
              summary: action.summary,
              input: JSON.stringify(input).slice(0, 2000),
            };
          }
        }
        break;
      }
      case "stream_event": {
        if (message.parent_tool_use_id !== null) break;
        const event = message.event;
        if (
          event.type === "content_block_delta" &&
          event.delta.type === "text_delta" &&
          event.delta.text !== ""
        ) {
          yield { kind: "text_delta", text: event.delta.text };
        }
        break;
      }
      case "user": {
        if (message.parent_tool_use_id !== null || typeof message.message.content === "string") break;
        for (const block of message.message.content) {
          if (block.type === "tool_result") {
            yield {
              kind: "tool_finished",
              toolUseId: block.tool_use_id,
              isError: block.is_error === true,
              output: outputText(block.content),
            };
          }
        }
        break;
      }
      case "rate_limit_event": {
        const { status, resetsAt, errorCode } = message.rate_limit_info;
        if (status !== "rejected") break;
        limit =
          errorCode === "credits_required"
            ? { kind: "credit" }
            : { kind: "wait", ...untilSeconds(resetsAt, new Date()) };
        break;
      }
      case "result": {
        const id = message.session_id;
        const failed = message.subtype !== "success" || message.is_error;
        const words = (message.subtype === "success" ? message.result : message.errors.join("; ")).slice(
          0,
          300,
        );
        // The words can tell more, such as an account with no credit behind a refused request.
        const read = failed ? limitOf(words) : null;
        const found: EngineLimit | null = read?.kind === "credit" ? read : (limit ?? read);
        if (failed && authFailed) {
          yield { kind: "turn_failed", reason: loginFailed, loginExpired: true, engineSessionId: id };
        } else if (failed && found !== null) {
          const reason = words === "" ? limitLines[found.kind] : `${limitLines[found.kind]} (${words})`;
          yield { kind: "turn_failed", reason, limit: found, engineSessionId: id };
        } else if (message.subtype !== "success") {
          yield {
            kind: "turn_failed",
            reason: plainEnd(message.subtype, message.errors),
            engineSessionId: id,
          };
        } else if (message.is_error) {
          yield {
            kind: "turn_failed",
            reason: message.result || "Claude could not answer.",
            engineSessionId: id,
          };
        } else {
          yield { kind: "turn_finished", engineSessionId: id, usage: usageOf(message.usage) };
        }
        return;
      }
      default:
        break;
    }
  }
}
