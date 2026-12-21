// Lists the folders of the computer for the folder picker, and makes new ones. The page cannot open
// the computer's own file dialog, because it may run on a phone.
import { mkdir, readdir, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import type { FolderItem, FolderListing, FolderPlace } from "../../../shared/folders.ts";
import { HttpError } from "../../http/router.ts";
import type { FolderError } from "../../../shared/folders.ts";

export interface FolderRoots {
  // Replaces the person's home folder, and hides the drives. Only the demo sets it.
  readonly home: string | null;
}

const statusOf: Readonly<Record<FolderError, number>> = {
  "folder-missing": 404,
  "cannot-read": 403,
  "already-exists": 409,
  "bad-name": 400,
  "cannot-write": 403,
};

function folderError(reason: FolderError): HttpError {
  return new HttpError(statusOf[reason], reason);
}

async function isFolder(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isDirectory();
  } catch {
    return false;
  }
}

// A name the person does not need to see: hidden folders and the system's own folders of Windows.
function hidden(name: string): boolean {
  return name.startsWith(".") || name.startsWith("$") || name === "System Volume Information";
}

async function firstFolder(paths: readonly string[]): Promise<string | null> {
  for (const path of paths) if (await isFolder(path)) return path;
  return null;
}

// The drives of a Windows computer, such as C: and D:.
async function drives(): Promise<FolderPlace[]> {
  if (process.platform !== "win32") return [];
  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
  const found = await Promise.all(
    letters.map(async (letter) => ((await isFolder(`${letter}:\\`)) ? letter : null)),
  );
  return found
    .filter((letter) => letter !== null)
    .map((letter) => ({ kind: "drive", path: `${letter}:\\`, name: `${letter}:` }));
}

// Where the picker can start: home, Documents and Desktop (also in OneDrive on Windows), and the drives.
export async function placesOf(roots: FolderRoots): Promise<FolderPlace[]> {
  const home = roots.home ?? homedir();
  const places: FolderPlace[] = [{ kind: "home", path: home, name: "" }];
  const documents = await firstFolder([join(home, "Documents"), join(home, "OneDrive", "Documents")]);
  if (documents !== null) places.push({ kind: "documents", path: documents, name: "" });
  const desktop = await firstFolder([join(home, "Desktop"), join(home, "OneDrive", "Desktop")]);
  if (desktop !== null) places.push({ kind: "desktop", path: desktop, name: "" });
  if (roots.home === null) places.push(...(await drives()));
  return places;
}

// The folder at `path` (the home folder when none) and the folders inside it, sorted by name.
export async function listFolder(roots: FolderRoots, path: string | null): Promise<FolderListing> {
  const folder = resolve(path === null || path === "" ? (roots.home ?? homedir()) : path);
  if (!(await isFolder(folder))) throw folderError("folder-missing");
  let names: string[];
  try {
    names = await readdir(folder);
  } catch {
    throw folderError("cannot-read");
  }
  const checked = await Promise.all(
    names
      .filter((name) => !hidden(name))
      .map(async (name): Promise<FolderItem | null> => {
        const full = join(folder, name);
        return (await isFolder(full)) ? { name, path: full } : null;
      }),
  );
  const folders = checked
    .filter((item) => item !== null)
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base", numeric: true }));
  const parent = dirname(folder);
  return {
    path: folder,
    name: basename(folder) || folder,
    parent: parent === folder ? null : parent,
    folders,
    places: await placesOf(roots),
  };
}

const reservedOnWindows = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;

// True for a name that Windows and Linux both accept for a new folder.
export function goodFolderName(name: string): boolean {
  // eslint-disable-next-line no-control-regex -- control characters are not allowed in a file name
  if (/[<>:"/\\|?*\u0000-\u001f]/.test(name)) return false;
  if (name !== name.trim() || name.endsWith(".")) return false;
  if (name === "" || name === "." || name === "..") return false;
  return !reservedOnWindows.test(name);
}

// Makes a folder inside `parent`, and gives its path.
export async function createFolder(parent: string, name: string): Promise<string> {
  if (!goodFolderName(name)) throw folderError("bad-name");
  const where = resolve(parent);
  if (!(await isFolder(where))) throw folderError("folder-missing");
  const folder = join(where, name);
  try {
    await mkdir(folder);
  } catch (error) {
    throw folderError((error as NodeJS.ErrnoException).code === "EEXIST" ? "already-exists" : "cannot-write");
  }
  return folder;
}
