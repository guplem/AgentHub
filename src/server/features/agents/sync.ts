// Keeps the files that Agent Hub owns inside an agent's folder in step with its skills: the pointer
// files that let a vendor's app find `skills/`, and the skills block of AGENTS.md. A real skill or
// any other file of the person is never overwritten. When the folder cannot be written, nothing
// happens and no error shows: some organisations block these folders.
import { mkdir, readdir, readFile, rm, rmdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Skill } from "../../../shared/agents.ts";
import { writeFileAtomic } from "../../state/files.ts";
import { listSkills } from "./folder.ts";
import { isPointer, pointerText, withSkillsBlock } from "./skill-text.ts";

const pointerBases = [".agents/skills", ".claude/skills"] as const;

// The text of a file, "missing" when there is none, or "unreadable" for any other error: a file that
// cannot be read is never taken for a missing one and written over.
type FileState = { kind: "text"; text: string } | { kind: "missing" } | { kind: "unreadable" };

// Fails on a file in another encoding, such as one of an older Windows program: read as UTF-8, it
// would lose its accents for good when it is written again.
const utf8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

async function readState(path: string): Promise<FileState> {
  try {
    return { kind: "text", text: utf8.decode(await readFile(path)) };
  } catch (error) {
    return { kind: (error as NodeJS.ErrnoException).code === "ENOENT" ? "missing" : "unreadable" };
  }
}

const readOrNull = async (path: string): Promise<string | null> => {
  const state = await readState(path);
  return state.kind === "text" ? state.text : null;
};

async function quietly(work: () => Promise<unknown>): Promise<void> {
  try {
    await work();
  } catch {
    // The folder refuses writes. The agent still works; only the vendor's app misses the pointer.
  }
}

// The name of a skill's folder in `skills/`, which its pointers use too.
const folderName = (skill: Skill): string => skill.path.split("/")[1] ?? skill.name;

async function writePointer(folder: string, base: string, skill: Skill): Promise<void> {
  const dir = join(folder, base, folderName(skill));
  const file = join(dir, "SKILL.md");
  const want = pointerText(skill.name, skill.description, folderName(skill));
  const have = await readState(file);
  if (have.kind === "unreadable") return;
  if (have.kind === "text" && (have.text === want || !isPointer(have.text))) return;
  await quietly(async () => {
    await mkdir(dir, { recursive: true });
    await writeFile(file, want);
  });
}

// Removes the pointers whose skill left `skills/`. Names are compared without case, because Windows
// sees `Invoice` and `invoice` as the same folder.
async function removeStalePointers(folder: string, base: string, names: ReadonlySet<string>): Promise<void> {
  let entries: string[];
  try {
    entries = await readdir(join(folder, base));
  } catch {
    return;
  }
  for (const name of entries) {
    if (names.has(name.toLowerCase())) continue;
    const file = join(folder, base, name, "SKILL.md");
    const text = await readOrNull(file);
    if (text === null || !isPointer(text)) continue;
    await quietly(async () => {
      await rm(file);
      await rmdir(join(folder, base, name)).catch(() => undefined);
    });
  }
}

export async function syncPointers(folder: string, skills: readonly Skill[]): Promise<void> {
  const own = skills.filter((skill) => skill.place === "skills");
  const names = new Set(own.map((skill) => folderName(skill).toLowerCase()));
  for (const base of pointerBases) {
    for (const skill of own) await writePointer(folder, base, skill);
    await removeStalePointers(folder, base, names);
  }
}

// Updates the skills block of AGENTS.md. A folder with no AGENTS.md is left as it is, and so is an
// AGENTS.md with no block when the agent keeps no skills in `skills/`.
export async function syncSkillsList(folder: string, skills: readonly Skill[]): Promise<void> {
  const file = join(folder, "AGENTS.md");
  const text = await readOrNull(file);
  if (text === null) return;
  const own = skills.filter((skill) => skill.place === "skills");
  if (own.length === 0 && !text.includes("agenthub:skills:start")) return;
  const next = withSkillsBlock(text, own);
  if (next === text) return;
  await quietly(() => writeFileAtomic(file, next));
}

// Brings the pointers and the skills list in step, and gives the skills found.
export async function syncAgentFolder(folder: string): Promise<Skill[]> {
  const skills = await listSkills(folder);
  await syncPointers(folder, skills);
  await syncSkillsList(folder, skills);
  return skills;
}
