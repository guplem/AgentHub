// The files that go in and out of a chat, always inside the agent's folder.
import { mkdir, readdir, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { memoryFolders, resultFolders } from "../../../shared/agents.ts";
import { chatError } from "./errors.ts";

const attachments = "attachments";
const windowsDevice = /^(con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³])(\..*)?$/i;

// A file name that Windows and Linux both take, close to the one the person gave.
export function safeFileName(name: string): string {
  const base = name.split(/[\\/]/).at(-1) ?? "";
  const clean = base
    // eslint-disable-next-line no-control-regex -- a control character has no place in a file name
    .replace(/[\u0000-\u001f\u007f<>:"|?*]/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^[. ]+|[. ]+$/g, "");
  const dot = clean.lastIndexOf(".");
  const [stem, extension] = dot > 0 ? [clean.slice(0, dot), clean.slice(dot)] : [clean, ""];
  const short = `${stem.slice(0, 100).trimEnd()}${extension.slice(0, 20)}`;
  if (short === "") return "file";
  return windowsDevice.test(short) ? `file ${short}` : short;
}

// Keeps an attached file in `attachments/`, under a new name when the name is in use. Gives its
// path inside the folder.
export async function saveAttachment(folder: string, name: string, content: Uint8Array): Promise<string> {
  const safe = safeFileName(name);
  const dot = safe.lastIndexOf(".");
  const [stem, extension] = dot > 0 ? [safe.slice(0, dot), safe.slice(dot)] : [safe, ""];
  // Never makes the agent's folder itself: a lost folder must not come back empty.
  const there = await stat(folder).catch(() => null);
  if (there?.isDirectory() !== true) throw chatError("folder-missing");
  await mkdir(join(folder, attachments)).catch((error: unknown) => {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
  });
  for (let copy = 1; ; copy += 1) {
    const file = copy === 1 ? safe : `${stem} (${String(copy)})${extension}`;
    try {
      // "wx" never writes over a file.
      await writeFile(join(folder, attachments, file), content, { flag: "wx" });
      return `${attachments}/${file}`;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST" || copy >= 1000) throw error;
    }
  }
}

// What the agent keeps for itself or got from the person: never shown as made for the person.
const ownPlaces = new Set<string>([...memoryFolders, "skills", attachments, "agents.md", "claude.md"]);
const maxEntries = 5_000;
const maxDepth = 8;
const maxShown = 10;

export interface FolderState {
  // What was looked at. A folder with too many files shows only its results.
  readonly scope: "all" | "exports" | "none";
  // Each file with a mark that changes when the file does.
  readonly files: ReadonlyMap<string, string>;
}

// Every file under `start`, or null when there are more than `most`.
async function filesUnder(folder: string, start: string, most: number): Promise<Map<string, string> | null> {
  const found = new Map<string, string>();
  const folders: { path: string; depth: number }[] = [{ path: start, depth: 0 }];
  for (let next = folders.shift(); next !== undefined; next = folders.shift()) {
    const { path, depth } = next;
    const entries = await readdir(join(folder, path), { withFileTypes: true }).catch(() => []);
    const files: string[] = [];
    for (const entry of entries) {
      if (entry.name.startsWith(".") || entry.name === "node_modules") continue;
      if (path === "" && ownPlaces.has(entry.name.toLowerCase())) continue;
      const inside = path === "" ? entry.name : `${path}/${entry.name}`;
      if (entry.isDirectory() && depth < maxDepth) folders.push({ path: inside, depth: depth + 1 });
      else if (entry.isFile()) files.push(inside);
    }
    if (found.size + files.length > most || folders.length > most) return null;
    await Promise.all(
      files.map(async (inside) => {
        // A file may go away between the two looks.
        const info = await stat(join(folder, inside)).catch(() => null);
        if (info !== null) found.set(inside, `${String(info.mtimeMs)}:${String(info.size)}`);
      }),
    );
  }
  return found;
}

// The files of the folder that could be made for the person.
export async function folderState(folder: string, most = maxEntries): Promise<FolderState> {
  const all = await filesUnder(folder, "", most);
  if (all !== null) return { scope: "all", files: all };
  const files = new Map<string, string>();
  for (const results of resultFolders) {
    const found = await filesUnder(folder, results, most);
    if (found === null) return { scope: "none", files: new Map() };
    for (const [path, mark] of found) files.set(path, mark);
  }
  return { scope: "exports", files };
}

// The files that are new or different since `before`.
export function madeFiles(before: FolderState, after: FolderState): string[] {
  if (before.scope !== after.scope) return [];
  return [...after.files]
    .filter(([path, mark]) => before.files.get(path) !== mark)
    .map(([path]) => path)
    .sort((a, b) => a.localeCompare(b))
    .slice(0, maxShown);
}
