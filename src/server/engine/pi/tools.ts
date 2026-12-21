// What a Pi tool does, in the shared permission words. Pi's tools are read, write, edit, bash,
// grep, find and ls. Pure, for tests.
import { posix, win32 } from "node:path";
import { commandStaysInside, isInside, type Platform, type ToolAction } from "../permissions.ts";

const writeTools = new Set(["write", "edit"]);
const readTools = new Set(["read", "grep", "find", "ls"]);
// Agent Hub's own tool: it only asks the person.
const ownTools = new Set(["AskUserQuestion"]);

function text(input: Readonly<Record<string, unknown>>, key: string): string {
  const value = input[key];
  return typeof value === "string" ? value : "";
}

function short(value: string, limit = 120): string {
  const line = value.replace(/\s+/g, " ").trim();
  return line.length > limit ? `${line.slice(0, limit - 1)}…` : line;
}

// Pi's own settings in the agent's folder: a write there could change the next turn.
function isSettings(folder: string, path: string, platform: Platform): boolean {
  const paths = platform === "win32" ? win32 : posix;
  return isInside(paths.join(folder, ".pi"), paths.resolve(folder, path), platform);
}

export function describePiTool(
  name: string,
  input: Readonly<Record<string, unknown>>,
  folder: string,
  platform: Platform = process.platform,
): ToolAction {
  // Pi drops one leading `@` from a path before it uses it.
  const raw = text(input, "path");
  const path = raw.startsWith("@") ? raw.slice(1) : raw;
  if (writeTools.has(name)) {
    return {
      inside: path !== "" && isInside(folder, path, platform) && !isSettings(folder, path, platform),
      kind: "write-outside",
      summary: `Write to ${short(path)}`,
    };
  }
  if (readTools.has(name)) {
    return {
      inside: path === "" || isInside(folder, path, platform),
      kind: "read-outside",
      summary: path === "" ? `Search for ${short(text(input, "pattern"))}` : `Read ${short(path)}`,
    };
  }
  if (name === "bash") {
    const command = text(input, "command");
    return {
      inside: commandStaysInside(folder, command, platform),
      kind: "run-command",
      summary: `Run: ${short(command)}`,
    };
  }
  if (ownTools.has(name)) return { inside: true, kind: "other", summary: name };
  return { inside: false, kind: "other", summary: `Use ${name}` };
}
