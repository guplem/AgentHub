// Turns the updates of `agy acp` into engine events, and its tool calls into the shared permission
// words. Pure, for tests.
import { posix, win32 } from "node:path";
import type {
  ActionKind,
  EngineEvent,
  EngineQuestion,
  QuestionAnswer,
} from "../../../shared/engine-events.ts";
import { listOf, recordOf, textOf, type RpcRecord } from "../../platform/json-rpc.ts";
import { commandStaysInside, isInside, type ToolAction } from "../permissions.ts";
import { limitOf } from "../limits.ts";
import type { FailureHint } from "../push-turn.ts";
import { short, shownPath, type FolderView } from "../words.ts";

const questionTool = "ask_question";

// Files that change what Antigravity may do or runs by itself, such as `.agents/hooks.json`: a
// write there counts as outside. The agent's skills are its own.
function isSettings(target: string, { folder, platform }: FolderView): boolean {
  const { join, resolve } = platform === "win32" ? win32 : posix;
  const path = resolve(folder, target);
  if (isInside(join(folder, ".agents", "skills"), path, platform)) return false;
  return [".agents", ".agent", ".gemini"].some((name) => isInside(join(folder, name), path, platform));
}

const kinds: Readonly<Record<string, ActionKind>> = {
  read: "read-outside",
  search: "read-outside",
  edit: "write-outside",
  delete: "write-outside",
  move: "write-outside",
  execute: "run-command",
  fetch: "network",
};

// Antigravity's own tools whose titles say only an internal name, such as "Run run_workflow".
function ownTool(name: string, input: RpcRecord): ToolAction | null {
  const line = (words: string, detail: unknown): string =>
    textOf(detail) === "" ? words : `${words}: ${short(textOf(detail))}`;
  switch (name) {
    case "run_workflow":
      return { inside: false, kind: "run-command", summary: line("Run a script", input["Description"]) };
    case "invoke_subagent":
      return { inside: false, kind: "other", summary: line("Start a helper", input["Role"]) };
    case "define_subagent":
      return { inside: false, kind: "other", summary: line("Prepare a helper", input["Description"]) };
    case "manage_subagents":
      return { inside: false, kind: "other", summary: "Look after its helpers" };
    case "manage_task":
      return { inside: false, kind: "other", summary: "Look after a command that still runs" };
    default:
      return null;
  }
}

export function describeCall(call: RpcRecord, view: FolderView): ToolAction {
  const name = textOf(call["name"]);
  const input = recordOf(call["rawInput"]);
  const own = ownTool(name, input);
  if (own !== null) return own;
  const title = short(textOf(call["title"])) || short(name) || "Do something";
  const web = /url|web|browser/.test(name);
  const kind = web ? "network" : (kinds[textOf(call["kind"])] ?? "other");
  if (kind === "run-command") {
    const command = textOf(input["CommandLine"]);
    return {
      inside: command !== "" && commandStaysInside(view.folder, command, view.platform),
      kind,
      summary: `Run: ${command === "" ? title : short(command)}`,
    };
  }
  if (kind === "network") {
    const target = textOf(input["query"]) || textOf(input["Url"]) || textOf(input["url"]);
    return { inside: false, kind, summary: `Open ${target === "" ? title : short(target)}` };
  }
  const paths = listOf(call["locations"])
    .map((location) => textOf(location["path"]))
    .filter((path) => path !== "");
  if (kind === "other" || paths.length === 0) return { inside: false, kind, summary: title };
  const writes = kind === "write-outside";
  const free = (path: string): boolean =>
    isInside(view.folder, path, view.platform) && !(writes && isSettings(path, view));
  const shown = short(paths.map((path) => shownPath(path, view)).join(", "));
  return { inside: paths.every(free), kind, summary: `${writes ? "Write to" : "Read"} ${shown}` };
}

// Antigravity tells an error of its service as a message of the agent, and then ends the turn as
// if all went well.
const errorStart = /^\s*⚠\s*agent executor error:\s*/;

export interface Failure extends FailureHint {
  readonly reason: string;
}

export const loginFailed = "The Antigravity login does not work. Log in again.";

export function failureOf(message: string): Failure {
  const words = short(message, 300);
  if (/\b401\b|UNAUTHENTICATED|authentication required|sign in|invalid_grant/i.test(message))
    return { reason: loginFailed, loginExpired: true };
  const limit = limitOf(message);
  if (limit !== null) return { reason: `Antigravity reached its usage limit. (${words})`, limit };
  if (/\b503\b|UNAVAILABLE|overloaded/i.test(message))
    return { reason: `Antigravity is very busy now. Try again in some minutes. (${words})` };
  return { reason: `Antigravity stopped before it finished. Try again. (${words})` };
}

export interface UpdateMapper {
  // The events of one update.
  readonly map: (update: RpcRecord) => EngineEvent[];
  // The rest of the text, at the end of the turn.
  readonly flush: () => EngineEvent[];
  // The error that the agent told as a message, if it did.
  readonly failure: () => Failure | null;
}

function outputOf(update: RpcRecord): string {
  return listOf(update["content"])
    .map((block) => textOf(recordOf(block["content"])["text"]))
    .join("\n")
    .slice(0, 2000);
}

export function createMapper(view: FolderView): UpdateMapper {
  // The text comes only in pieces: the whole block goes out when another thing starts.
  let block: { id: string; text: string } | null = null;
  let failure: Failure | null = null;
  const started = new Set<string>();
  const finished = new Set<string>();
  const flush = (): EngineEvent[] => {
    const whole = block;
    block = null;
    return whole === null ? [] : [{ kind: "text", text: whole.text, messageId: whole.id }];
  };
  const mapText = (update: RpcRecord): EngineEvent[] => {
    const text = textOf(recordOf(update["content"])["text"]);
    if (text === "") return [];
    if (errorStart.test(text)) {
      failure = failureOf(text.replace(errorStart, ""));
      return flush();
    }
    const id = textOf(update["messageId"]) || (block?.id ?? "message");
    const before = block !== null && block.id !== id ? flush() : [];
    block = { id, text: (block?.text ?? "") + text };
    return [...before, { kind: "text_delta", text }];
  };
  const mapTool = (update: RpcRecord): EngineEvent[] => {
    const id = textOf(update["toolCallId"]);
    if (id === "") return [];
    // The questions show as a card, below the words that came before them.
    if (textOf(update["name"]) === questionTool) return flush();
    const events: EngineEvent[] = [];
    if (!started.has(id)) {
      started.add(id);
      const input = JSON.stringify(update["rawInput"] ?? {}).slice(0, 2000);
      const name = textOf(update["name"]) || textOf(update["kind"]) || "tool";
      const { summary } = describeCall(update, view);
      events.push(...flush(), { kind: "tool_started", toolUseId: id, name, summary, input });
    }
    const status = update["status"];
    if ((status === "completed" || status === "failed") && !finished.has(id)) {
      finished.add(id);
      const isError = status === "failed";
      events.push({ kind: "tool_finished", toolUseId: id, isError, output: outputOf(update) });
    }
    return events;
  };
  return {
    flush,
    failure: () => failure,
    map: (update) => {
      switch (update["sessionUpdate"]) {
        case "agent_message_chunk":
          return mapText(update);
        case "tool_call":
        case "tool_call_update":
          return mapTool(update);
        default:
          return [];
      }
    },
  };
}

interface FormField {
  readonly name: string;
  readonly question: EngineQuestion;
  // The value that the form wants for each option.
  readonly values: readonly string[];
}

// The questions of a form: each field with choices, or a free text. A field `<name>_other` takes
// the person's own words for `<name>`. Null: the form wants something that a card cannot give.
export function formFields(schema: RpcRecord): FormField[] | null {
  const properties = recordOf(schema["properties"]);
  const fields: FormField[] = [];
  for (const [name, value] of Object.entries(properties)) {
    if (name.endsWith("_other") && Object.hasOwn(properties, name.slice(0, -"_other".length))) continue;
    const field = recordOf(value);
    const multiSelect = field["type"] === "array";
    if (!multiSelect && field["type"] !== "string") return null;
    const source = multiSelect ? recordOf(field["items"]) : field;
    const choices = listOf(source["oneOf"] ?? source["anyOf"]);
    const plain = Array.isArray(source["enum"]) ? source["enum"].map(textOf) : [];
    fields.push({
      name,
      values: choices.length > 0 ? choices.map((choice) => textOf(choice["const"])) : plain,
      question: {
        question: textOf(field["title"]) || textOf(field["description"]) || name,
        header: "",
        multiSelect,
        options:
          choices.length > 0
            ? choices.map((choice) => ({ label: textOf(choice["title"]), description: "" }))
            : plain.map((label) => ({ label, description: "" })),
      },
    });
  }
  return fields.length === 0 ? null : fields;
}

export function formContent(
  fields: readonly FormField[],
  answers: readonly QuestionAnswer[],
  schema: RpcRecord,
): RpcRecord {
  const properties = recordOf(schema["properties"]);
  const content: Record<string, unknown> = {};
  fields.forEach(({ name, question, values }, index) => {
    const answer = answers[index];
    if (answer === undefined) return;
    const own = answer.other?.trim() ?? "";
    if (own !== "") {
      const other = `${name}_other`;
      const apart = Object.hasOwn(properties, other);
      content[apart ? other : name] = own;
      // With several answers allowed, the person's own words come beside the picked options.
      if (!apart || !question.multiSelect || answer.selected.length === 0) return;
    }
    const picked = answer.selected.flatMap((one) => values[one] ?? []);
    if (question.multiSelect) content[name] = picked;
    else if (picked[0] !== undefined) content[name] = picked[0];
  });
  return content;
}
