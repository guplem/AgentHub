// Turns the messages of `codex app-server` into engine events. Pure, for tests.
import { posix, win32 } from "node:path";
import type { EngineEvent, EngineQuestion, QuestionAnswer } from "../../../shared/engine-events.ts";
import { recordOf, type RpcRecord } from "../../platform/json-rpc.ts";
import { isInside } from "../permissions.ts";

export interface MapOptions {
  readonly folder: string;
  readonly platform: NodeJS.Platform;
}

export function textOf(value: unknown): string {
  return typeof value === "string" ? value : "";
}

export function listOf(value: unknown): RpcRecord[] {
  return Array.isArray(value) ? value.map(recordOf) : [];
}

export function short(value: string, limit = 120): string {
  const line = value.replace(/\s+/g, " ").trim();
  return line.length > limit ? `${line.slice(0, limit - 1)}…` : line;
}

// A path as a person knows it: from the agent's folder when it is inside.
export function shownPath(path: string, options: MapOptions): string {
  if (!isInside(options.folder, path, options.platform)) return path;
  const paths = options.platform === "win32" ? win32 : posix;
  return paths.relative(options.folder, paths.resolve(options.folder, path)) || path;
}

// The command that the model wrote, without the shell that Codex wraps around it.
export function commandOf(item: RpcRecord): string {
  const actions = listOf(item["commandActions"]);
  const only = actions.length === 1 ? textOf(actions[0]?.["command"]) : "";
  if (only !== "") return only;
  const whole = textOf(item["command"]);
  const wrapped = /^\S*sh(?:\.exe)?["']?\s+(?:-\w+\s+)*(?:-l?c|-Command)\s+(["'])([\s\S]*)\1$/i.exec(whole);
  return wrapped?.[2] ?? whole;
}

// Every path that a file change touches, also the new place of a moved file.
export function changedPaths(item: RpcRecord): string[] {
  return listOf(item["changes"]).flatMap((change) =>
    [textOf(change["path"]), textOf(recordOf(change["kind"])["move_path"])].filter((path) => path !== ""),
  );
}

interface Step {
  readonly name: string;
  readonly summary: string;
  readonly input?: string;
}

// The item as a step that the chat shows, or null for an item that is not one.
function stepOf(item: RpcRecord, options: MapOptions): Step | null {
  switch (item["type"]) {
    case "commandExecution": {
      const command = commandOf(item);
      return { name: "command", summary: `Run: ${short(command)}`, input: command.slice(0, 2000) };
    }
    case "fileChange": {
      const paths = changedPaths(item).map((path) => shownPath(path, options));
      return { name: "edit", summary: `Write to ${short(paths.join(", "))}` };
    }
    case "webSearch": {
      const action = recordOf(item["action"]);
      const target = textOf(action["url"]) || textOf(item["query"]) || textOf(action["query"]);
      return { name: "web", summary: target === "" ? "Search the web" : `Open ${short(target)}` };
    }
    case "mcpToolCall":
      return {
        name: textOf(item["tool"]),
        summary: `Use ${short(`${textOf(item["server"])} ${textOf(item["tool"])}`)}`,
        input: (JSON.stringify(item["arguments"]) as string | undefined)?.slice(0, 2000) ?? "",
      };
    case "imageView":
      return { name: "read", summary: `Read ${short(shownPath(textOf(item["path"]), options))}` };
    case "imageGeneration":
      return { name: "image", summary: "Make a picture" };
    default:
      return null;
  }
}

function outputOf(item: RpcRecord): string {
  const output = textOf(item["aggregatedOutput"]) || textOf(recordOf(item["error"])["message"]);
  if (output !== "") return output.slice(0, 2000);
  return listOf(recordOf(item["result"])["content"])
    .map((block) => textOf(block["text"]))
    .join("\n")
    .slice(0, 2000);
}

export function itemStarted(item: RpcRecord, options: MapOptions): EngineEvent[] {
  const step = stepOf(item, options);
  return step === null ? [] : [{ kind: "tool_started", toolUseId: textOf(item["id"]), ...step }];
}

export function itemCompleted(item: RpcRecord, options: MapOptions): EngineEvent[] {
  if (item["type"] === "agentMessage") {
    const text = textOf(item["text"]);
    // A message with questions shows as a card, not as text.
    if (text === "" || asyncQuestions(item).length > 0) return [];
    return [{ kind: "text", text, messageId: textOf(item["id"]) }];
  }
  if (stepOf(item, options) === null) return [];
  const isError = item["status"] === "failed" || item["status"] === "declined";
  return [{ kind: "tool_finished", toolUseId: textOf(item["id"]), isError, output: outputOf(item) }];
}

function optionsOf(value: unknown): EngineQuestion["options"] {
  if (!Array.isArray(value)) return [];
  return value.map((option: unknown) =>
    typeof option === "string"
      ? { label: option, description: "" }
      : { label: textOf(recordOf(option)["label"]), description: textOf(recordOf(option)["description"]) },
  );
}

// Codex asks in two ways. Newer models send a message with `questions` and work on; the answer goes
// back as a message of the person.
export function asyncQuestions(item: RpcRecord): EngineQuestion[] {
  return listOf(item["questions"]).map((question) => ({
    question: textOf(question["title"]),
    header: "",
    multiSelect: false,
    options: optionsOf(question["options"]),
  }));
}

// Others wait inside a request (`item/tool/requestUserInput`).
export function requestQuestions(params: RpcRecord): EngineQuestion[] {
  return listOf(params["questions"]).map((question) => ({
    question: textOf(question["question"]),
    header: textOf(question["header"]),
    multiSelect: false,
    options: optionsOf(question["options"]),
  }));
}

export function answerText(question: EngineQuestion | undefined, answer: QuestionAnswer | undefined): string {
  const own = answer?.other?.trim() ?? "";
  if (own !== "") return own;
  return (answer?.selected ?? []).map((picked) => question?.options[picked]?.label ?? "").join(", ");
}

const limits = new Set([
  "usageLimitExceeded",
  "apiKeySpendLimitExceeded",
  "projectSpendLimitExceeded",
  "organizationSpendLimitExceeded",
  "gatewaySpendLimitExceeded",
  "rateLimitExceeded",
]);

export const loginFailed = "The ChatGPT login does not work. Log in again.";

export interface Failure {
  readonly reason: string;
  readonly loginExpired?: true;
}

// Why the turn failed, in plain words. The program's own words follow, for help: for a usage limit
// they say when it ends.
export function failureOf(error: RpcRecord): Failure {
  const info = error["codexErrorInfo"];
  const words = short(textOf(error["message"]), 300);
  const status = Object.values(recordOf(info)).map((detail) => recordOf(detail)["httpStatusCode"])[0];
  const withWords = (line: string): Failure => ({ reason: words === "" ? line : `${line} (${words})` });
  if (info === "unauthorized" || status === 401) return { reason: loginFailed, loginExpired: true };
  if (typeof info === "string" && limits.has(info)) return withWords("ChatGPT reached its usage limit.");
  if (status === 403)
    return withWords("Your ChatGPT plan does not allow this. You may need a paid plan, such as Plus.");
  if (info === "serverOverloaded") return withWords("ChatGPT is very busy now. Try again in some minutes.");
  if (info === "contextWindowExceeded") return withWords("This chat grew too long. Start a new chat.");
  if (typeof info === "object" && info !== null)
    return withWords("ChatGPT could not be reached. Check the internet connection, and try again.");
  return withWords("ChatGPT stopped before it finished. Try again.");
}
