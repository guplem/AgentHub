// Writes the standard layout of a new agent (`docs/product.md`, "An agent").
import { mkdir, readdir, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { isRefusedByMac } from "../../platform/mac-facts.ts";
import { panelRules, skillsList } from "./sections.ts";
import { agentTexts, type AgentLanguage } from "./texts.ts";

// Device names that Windows refuses as a folder name, also before a dot ("aux.notes").
const reservedOnWindows = /^(con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³])(\.|$)/i;

// A folder name that Windows and Linux both accept, kept close to what the person typed: spaces and
// accents stay; the characters that Windows refuses go.
export function folderNameFor(name: string): string {
  const cleaned = name
    .replace(/[<>:"/\\|?*]/g, " ")
    // eslint-disable-next-line no-control-regex -- control characters are not allowed in a file name
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[. ]+/, "")
    .replace(/[. ]+$/, "")
    .slice(0, 80)
    .trim();
  if (cleaned === "") return "Agent";
  const reserved = reservedOnWindows.exec(cleaned);
  if (reserved === null) return cleaned;
  const device = reserved[1] ?? "";
  return `${device} agent${cleaned.slice(device.length)}`;
}

export interface NewAgentText {
  readonly name: string;
  readonly purpose: string;
  readonly language: AgentLanguage;
}

// The AGENTS.md of a new agent: who it is, its goal, how it behaves, and its skills.
export function agentsFileText({ name, purpose, language }: NewAgentText): string {
  const t = agentTexts[language];
  const goal = purpose.trim() === "" ? t.noGoal : purpose.trim();
  return [
    `# ${name}`,
    "",
    `## ${t.whoTitle}`,
    "",
    t.who.replace("{name}", () => name),
    "",
    `## ${t.goalTitle}`,
    "",
    goal,
    "",
    `## ${t.behaveTitle}`,
    "",
    ...t.behave.map((line) => `- ${line}`),
    "",
    `## ${t.panelTitle}`,
    "",
    t.panel,
    "",
    panelRules(language),
    "",
    `## ${t.skillsTitle}`,
    "",
    skillsList(language),
    "",
  ].join("\n");
}

// The files of a folder, by their path with "/".
export type AgentFiles = Readonly<Record<string, string>>;

// The files of an agent that starts from the person's own words.
export function newAgentFiles(text: NewAgentText): AgentFiles {
  return { "AGENTS.md": agentsFileText(text), "CLAUDE.md": "@AGENTS.md\n" };
}

export type CreateResult =
  { ok: true } | { ok: false; reason: "folder-not-empty" | "cannot-write" | "not-allowed" };

// "missing", "empty", or "full" when the folder holds anything.
async function folderState(folder: string): Promise<"missing" | "empty" | "full"> {
  try {
    return (await readdir(folder)).length === 0 ? "empty" : "full";
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "ENOENT") return "missing";
    // A file of that name is in the way.
    if (code === "ENOTDIR") return "full";
    throw error;
  }
}

const refusal = (error: unknown): "cannot-write" | "not-allowed" =>
  isRefusedByMac(error) ? "not-allowed" : "cannot-write";

const standardFolders = ["memory", "skills", "exports"];

// Makes the folder of a new agent. Refuses a folder that holds anything, so nothing is overwritten.
// When a step fails, what this call made goes again, so the person can simply try once more.
export async function writeNewAgent(folder: string, files: AgentFiles): Promise<CreateResult> {
  let state: "missing" | "empty" | "full";
  try {
    state = await folderState(folder);
  } catch (error) {
    return { ok: false, reason: refusal(error) };
  }
  if (state === "full") return { ok: false, reason: "folder-not-empty" };
  try {
    for (const sub of standardFolders) await mkdir(join(folder, sub), { recursive: true });
    for (const [path, content] of Object.entries(files)) {
      const file = join(folder, ...path.split("/"));
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file, content, { flag: "wx" });
    }
    return { ok: true };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") return { ok: false, reason: "folder-not-empty" };
    if (state === "missing") await rm(folder, { recursive: true, force: true }).catch(() => undefined);
    else {
      const made = new Set([
        ...standardFolders,
        ...Object.keys(files).map((path) => path.split("/")[0] ?? path),
      ]);
      for (const name of made) {
        await rm(join(folder, name), { recursive: true, force: true }).catch(() => undefined);
      }
    }
    return { ok: false, reason: refusal(error) };
  }
}
