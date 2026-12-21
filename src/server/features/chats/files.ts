// The files that go in and out of a chat, always inside the agent's folder.
import { mkdir, readdir, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";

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
  await mkdir(join(folder, attachments), { recursive: true });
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
const ownPlaces = new Set(["memory", "data", "skills", attachments, "agents.md", "claude.md"]);
const maxEntries = 5_000;
const maxDepth = 8;
const maxShown = 10;

export type FolderState = ReadonlyMap<string, string>;

// The files of the folder that could be made for the person, each with a mark that changes when it does.
export async function folderState(folder: string): Promise<FolderState> {
  const found = new Map<string, string>();
  const visit = async (path: string, depth: number): Promise<void> => {
    let entries;
    try {
      entries = await readdir(join(folder, path), { withFileTypes: true });
    } catch {
      return;
    }
    await Promise.all(
      entries.map(async (entry) => {
        if (found.size >= maxEntries) return;
        if (entry.name.startsWith(".") || entry.name === "node_modules") return;
        if (path === "" && ownPlaces.has(entry.name.toLowerCase())) return;
        const inside = path === "" ? entry.name : `${path}/${entry.name}`;
        if (entry.isDirectory() && depth < maxDepth) return visit(inside, depth + 1);
        if (!entry.isFile()) return;
        try {
          const info = await stat(join(folder, inside));
          found.set(inside, `${String(info.mtimeMs)}:${String(info.size)}`);
        } catch {
          // The file went away between the two looks.
        }
      }),
    );
  };
  await visit("", 0);
  return found;
}

// The files that are new or different since `before`.
export function madeFiles(before: FolderState, after: FolderState): string[] {
  return [...after]
    .filter(([path, mark]) => before.get(path) !== mark)
    .map(([path]) => path)
    .sort((a, b) => a.localeCompare(b))
    .slice(0, maxShown);
}
