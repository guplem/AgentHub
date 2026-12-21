// Writes the standard layout of a new agent (`docs/product.md`, "An agent").
import { mkdir, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { skillsBlock } from "./skill-text.ts";
import { agentTexts, type AgentLanguage } from "./texts.ts";

const reservedOnWindows = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;

// A folder name that Windows and Linux both accept, kept close to what the person typed: spaces and
// accents stay; the characters that Windows refuses go.
export function folderNameFor(name: string): string {
  const cleaned = name
    .replace(/[<>:"/\\|?*]/g, " ")
    // eslint-disable-next-line no-control-regex -- control characters are not allowed in a file name
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[. ]+$/, "")
    .slice(0, 80)
    .trim();
  if (cleaned === "" || /^\.+$/.test(cleaned)) return "Agent";
  return reservedOnWindows.test(cleaned) ? `${cleaned} agent` : cleaned;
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
    t.who.replace("{name}", name),
    "",
    `## ${t.goalTitle}`,
    "",
    goal,
    "",
    `## ${t.behaveTitle}`,
    "",
    ...t.behave.map((line) => `- ${line}`),
    "",
    `## ${t.skillsTitle}`,
    "",
    t.skillsNote,
    "",
    skillsBlock([]),
    "",
  ].join("\n");
}

export type CreateResult = { ok: true } | { ok: false; reason: "folder-not-empty" | "cannot-write" };

async function isEmptyOrMissing(folder: string): Promise<boolean> {
  try {
    return (await readdir(folder)).length === 0;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return true;
    throw error;
  }
}

// Makes the folder of a new agent. Refuses a folder that holds anything, so nothing is overwritten.
export async function writeNewAgent(folder: string, text: NewAgentText): Promise<CreateResult> {
  try {
    if (!(await isEmptyOrMissing(folder))) return { ok: false, reason: "folder-not-empty" };
    for (const sub of ["memory", "skills", "exports"]) await mkdir(join(folder, sub), { recursive: true });
    await writeFile(join(folder, "AGENTS.md"), agentsFileText(text), { flag: "wx" });
    await writeFile(join(folder, "CLAUDE.md"), "@AGENTS.md\n", { flag: "wx" });
    return { ok: true };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") return { ok: false, reason: "folder-not-empty" };
    return { ok: false, reason: "cannot-write" };
  }
}
