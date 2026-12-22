// Reads an agent's folder: its layout, its skills and its warnings. Knows the standard layout of
// `docs/product.md` and the older layout of the tutorial.
import { readdir, readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import {
  memoryFolders,
  resultFolders,
  type AgentLayout,
  type AgentWarning,
  type Skill,
  type SkillPlace,
} from "../../../shared/agents.ts";
import { firstLine, isPointer, readSkillHead } from "./skill-text.ts";

export async function isFolder(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isDirectory();
  } catch {
    return false;
  }
}

export async function exists(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

export async function isFile(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isFile();
  } catch {
    return false;
  }
}

async function readText(path: string): Promise<string | null> {
  try {
    return await readFile(path, "utf8");
  } catch {
    return null;
  }
}

// The names in a folder, sorted, or none when it cannot be read.
async function namesIn(path: string): Promise<string[]> {
  try {
    return (await readdir(path)).sort((a, b) => a.localeCompare(b));
  } catch {
    return [];
  }
}

// The skill folders under `base` (such as `skills`), each with a SKILL.md.
async function skillFolders(folder: string, base: string, place: SkillPlace): Promise<Skill[]> {
  const found: Skill[] = [];
  for (const name of await namesIn(join(folder, base))) {
    const text = await readText(join(folder, base, name, "SKILL.md"));
    if (text === null) continue;
    // A pointer only leads to a skill of `skills/`, which is listed already.
    if (place !== "skills" && isPointer(text)) continue;
    const head = readSkillHead(text);
    found.push({
      name: head.name ?? name,
      description: head.description ?? "",
      path: `${base}/${name}/SKILL.md`,
      place,
    });
  }
  return found;
}

// The commands in `.claude/commands/`, one Markdown file each.
async function commands(folder: string): Promise<Skill[]> {
  const base = ".claude/commands";
  const found: Skill[] = [];
  for (const file of await namesIn(join(folder, base))) {
    if (!file.toLowerCase().endsWith(".md")) continue;
    const text = await readText(join(folder, base, file));
    if (text === null) continue;
    const head = readSkillHead(text);
    found.push({
      name: file.slice(0, -3),
      description: head.description ?? firstLine(text),
      path: `${base}/${file}`,
      place: "commands",
    });
  }
  return found;
}

// Every skill of the agent. When two places hold a skill of the same name, the first place wins:
// `skills/`, then `.agents/skills/`, `.claude/skills/` and `.claude/commands/`.
export async function listSkills(folder: string): Promise<Skill[]> {
  const all = [
    ...(await skillFolders(folder, "skills", "skills")),
    ...(await skillFolders(folder, ".agents/skills", "agents")),
    ...(await skillFolders(folder, ".claude/skills", "claude")),
    ...(await commands(folder)),
  ];
  const seen = new Set<string>();
  return all.filter((skill) => {
    const key = skill.name.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export async function instructionsOf(folder: string): Promise<AgentLayout["instructions"]> {
  if (await isFile(join(folder, "AGENTS.md"))) return "agents";
  if (await isFile(join(folder, "CLAUDE.md"))) return "claude";
  return null;
}

// The warnings of a folder, quickly, for the list of agents.
export async function warningsOf(folder: string): Promise<AgentWarning[]> {
  if (!(await isFolder(folder))) return ["missing-folder"];
  return (await instructionsOf(folder)) === null ? ["no-instructions"] : [];
}

async function firstFolder<Name extends string>(
  folder: string,
  names: readonly Name[],
): Promise<Name | null> {
  for (const name of names) if (await isFolder(join(folder, name))) return name;
  return null;
}

export async function readLayout(folder: string): Promise<AgentLayout> {
  if (!(await isFolder(folder))) {
    return {
      instructions: null,
      memory: null,
      exports: null,
      panel: false,
      skills: [],
      warnings: ["missing-folder"],
    };
  }
  const instructions = await instructionsOf(folder);
  return {
    instructions,
    memory: await firstFolder(folder, memoryFolders),
    exports: await firstFolder(folder, resultFolders),
    panel: await isFile(join(folder, "index.html")),
    skills: await listSkills(folder),
    warnings: instructions === null ? ["no-instructions"] : [],
  };
}
