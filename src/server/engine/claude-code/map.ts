// Turns the Agent SDK's messages into engine events. Pure, so recorded streams can test it.
// Adapted from Eva (guplem/eva, MIT).
import type { SDKMessage } from "@anthropic-ai/claude-agent-sdk";
import type { EngineEvent, TurnUsage } from "../../../shared/engine-events.ts";
import { describeTool } from "./tools.ts";

// The SDK names the login of a subscription with no key: Anthropic's terms do not let Agent Hub
// use it. A third-party provider (Bedrock, Vertex, Foundry, a gateway) also has no key, and is fine.
const providerVariables = [
  "CLAUDE_CODE_USE_BEDROCK",
  "CLAUDE_CODE_USE_VERTEX",
  "CLAUDE_CODE_USE_FOUNDRY",
  "ANTHROPIC_AUTH_TOKEN",
  "ANTHROPIC_BASE_URL",
];

export function usesSubscription(
  apiKeySource: string,
  environment: Readonly<Record<string, string>>,
): boolean {
  if (apiKeySource === "oauth") return true;
  if (apiKeySource !== "none") return false;
  return !providerVariables.some((name) => (environment[name] ?? "") !== "");
}

export const subscriptionRefused =
  "Agent Hub can use Claude only with an Anthropic Console account, billed by use. Log in again with that account.";
const loginFailed = "The Claude login no longer works. Log in again.";
const usageLimit = "Claude reached its usage limit. Try again later, or check the account's credit.";

export interface MapOptions {
  readonly folder: string;
  readonly environment: Readonly<Record<string, string>>;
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
  let refused = false;
  for await (const message of messages) {
    if (session === null && "session_id" in message && typeof message.session_id === "string") {
      session = message.session_id;
      yield { kind: "session_started", engineSessionId: session };
    }
    switch (message.type) {
      case "system": {
        if (message.subtype === "init" && usesSubscription(message.apiKeySource, options.environment)) {
          yield {
            kind: "turn_failed",
            reason: subscriptionRefused,
            loginExpired: true,
            engineSessionId: message.session_id,
          };
          return;
        }
        break;
      }
      case "assistant": {
        if (message.parent_tool_use_id !== null) break;
        if (message.error === "authentication_failed") authFailed = true;
        if (message.error === "rate_limit" || message.error === "billing_error") refused = true;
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
        if (message.rate_limit_info.status === "rejected") refused = true;
        break;
      }
      case "result": {
        const id = message.session_id;
        const failed = message.subtype !== "success" || message.is_error;
        if (failed && authFailed) {
          yield { kind: "turn_failed", reason: loginFailed, loginExpired: true, engineSessionId: id };
        } else if (failed && refused) {
          yield { kind: "turn_failed", reason: usageLimit, engineSessionId: id };
        } else if (message.subtype !== "success") {
          yield {
            kind: "turn_failed",
            reason: message.errors.join("; ") || message.subtype,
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
