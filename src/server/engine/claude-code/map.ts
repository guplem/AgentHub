// Turns the Agent SDK's messages into engine events. Pure, so recorded streams can test it.
// Adapted from Eva (guplem/eva, MIT).
import type { SDKMessage, SDKRateLimitInfo } from "@anthropic-ai/claude-agent-sdk";
import type { EngineEvent, TurnUsage } from "../../../shared/engine-events.ts";
import { describeTool } from "./tools.ts";

const loginFailed = "The Claude login no longer works. Log in again.";
const noCredit =
  "Claude could not charge this account: a payment failed, or it is out of credits. Check it on Anthropic's page, then try again.";
// The program's own lines, such as "run /login", which needs a terminal. Our words replace them.
const syntheticModel = "<synthetic>";

function windowWords(window: SDKRateLimitInfo["rateLimitType"]): string {
  if (window === "five_hour") return " for these five hours";
  return window?.startsWith("seven_day") === true ? " for this week" : "";
}

// When the person can go on, in the time of this computer. The program gives Unix seconds.
function resetWords(resetsAt: number | undefined, timeZone?: string): string | null {
  const date = new Date((resetsAt ?? Number.NaN) * 1000);
  if (Number.isNaN(date.getTime())) return null;
  const zone = timeZone === undefined ? {} : { timeZone };
  const day = date.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", ...zone });
  const time = date.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", ...zone });
  return `${day.replace(",", "")}, ${time}`;
}

// Why a limit ended the turn, and when the person can go on.
export function limitReason(info: SDKRateLimitInfo, timeZone?: string): string {
  const when = resetWords(info.resetsAt, timeZone);
  const next = when === null ? "Try again later." : `You can go on after ${when}.`;
  return `Claude reached its usage limit${windowWords(info.rateLimitType)}. ${next}`;
}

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
  // Why the account cannot answer now: its limit, or no credit.
  let refused: string | null = null;
  for await (const message of messages) {
    if (session === null && "session_id" in message && typeof message.session_id === "string") {
      session = message.session_id;
      yield { kind: "session_started", engineSessionId: session };
    }
    switch (message.type) {
      case "assistant": {
        if (message.parent_tool_use_id !== null) break;
        if (message.error === "authentication_failed" || message.error === "oauth_org_not_allowed")
          authFailed = true;
        if (message.error === "rate_limit") refused ??= limitReason({ status: "rejected" });
        if (message.error === "billing_error") refused = noCredit;
        const known = authFailed || refused !== null;
        if (known && message.error !== undefined && message.message.model === syntheticModel) break;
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
        // With extra use turned on, the turn goes on after the limit.
        const info = message.rate_limit_info;
        const ends = info.status === "rejected" && info.isUsingOverage !== true && info.overageInUse !== true;
        refused = ends ? limitReason(info) : null;
        break;
      }
      case "result": {
        const id = message.session_id;
        const failed = message.subtype !== "success" || message.is_error;
        if (failed && authFailed) {
          yield { kind: "turn_failed", reason: loginFailed, loginExpired: true, engineSessionId: id };
        } else if (failed && refused !== null) {
          yield { kind: "turn_failed", reason: refused, engineSessionId: id };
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
