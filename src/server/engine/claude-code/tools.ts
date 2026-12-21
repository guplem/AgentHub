// What a Claude Code tool does, in the shared permission words: whether it stays in the agent's
// folder, its action kind outside it, and a short line a person understands. Pure, for tests.
import { posix, win32 } from "node:path";
import type { ActionKind } from "../../../shared/engine-events.ts";
import { commandStaysInside, isInside, type Platform } from "../permissions.ts";

export interface ToolAction {
  // True when the action stays in the agent's folder: it runs without asking.
  readonly inside: boolean;
  readonly kind: ActionKind;
  readonly summary: string;
}

const writeTools = new Set(["Write", "Edit", "MultiEdit", "NotebookEdit"]);
const readTools = new Set(["Read", "Glob", "Grep", "LS"]);
const networkTools = new Set(["WebFetch", "WebSearch"]);
// Tools that only touch the conversation itself.
const ownTools = new Set([
  "TodoWrite",
  "Task",
  "Agent",
  "TaskCreate",
  "TaskUpdate",
  "TaskList",
  "TaskGet",
  "TaskStop",
  "TaskOutput",
  "ToolSearch",
  "EnterPlanMode",
  "ExitPlanMode",
  "Skill",
  "SlashCommand",
]);

// The program's own settings in the agent's folder: a write there could let later actions skip
// the questions, so it counts as outside.
function isSettings(folder: string, path: string, platform: Platform): boolean {
  const paths = platform === "win32" ? win32 : posix;
  return isInside(paths.join(folder, ".claude"), paths.resolve(folder, path), platform);
}

function text(input: Record<string, unknown>, ...keys: string[]): string {
  for (const key of keys) {
    const value = input[key];
    if (typeof value === "string" && value !== "") return value;
  }
  return "";
}

function short(value: string, limit = 120): string {
  const line = value.replace(/\s+/g, " ").trim();
  return line.length > limit ? `${line.slice(0, limit - 1)}…` : line;
}

export function describeTool(
  name: string,
  input: Record<string, unknown>,
  folder: string,
  platform: Platform = process.platform,
): ToolAction {
  if (writeTools.has(name)) {
    const path = text(input, "file_path", "notebook_path", "path");
    return {
      inside: path !== "" && isInside(folder, path, platform) && !isSettings(folder, path, platform),
      kind: "write-outside",
      summary: `Write to ${short(path)}`,
    };
  }
  if (readTools.has(name)) {
    // A search with no path looks in the agent's folder.
    const path = text(input, "file_path", "path");
    return {
      inside: path === "" || isInside(folder, path, platform),
      kind: "read-outside",
      summary: path === "" ? `Search for ${short(text(input, "pattern"))}` : `Read ${short(path)}`,
    };
  }
  if (name === "Bash" || name === "PowerShell") {
    const command = text(input, "command");
    return {
      inside: commandStaysInside(folder, command, platform),
      kind: "run-command",
      summary: `Run: ${short(command)}`,
    };
  }
  if (networkTools.has(name)) {
    return { inside: false, kind: "network", summary: `Open ${short(text(input, "url", "query"))}` };
  }
  if (ownTools.has(name)) return { inside: true, kind: "other", summary: name };
  return { inside: false, kind: "other", summary: `Use ${name}` };
}
