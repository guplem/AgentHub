// Lists the folders of the computer for the folder picker, and makes new ones. The page cannot open
// the computer's own file dialog, because it may run on a phone.
import { lstat, mkdir, readdir, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, dirname, isAbsolute, join, relative, resolve, win32 } from "node:path";
import type { FolderItem, FolderListing, FolderPlace } from "../../../shared/folders.ts";
import { HttpError } from "../../http/router.ts";
import type { FolderError } from "../../../shared/folders.ts";
import { isRefusedByMac } from "../../platform/mac-facts.ts";
import { hiddenOnMac, macPlaces } from "./mac.ts";
import { systemFolders } from "./known.ts";

export interface FolderRoots {
  // Replaces the person's home folder, and hides the drives. Only the demo sets it.
  readonly home: string | null;
}

const statusOf: Readonly<Record<FolderError, number>> = {
  "folder-missing": 404,
  "cannot-read": 403,
  "not-allowed": 403,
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

const onMac = process.platform === "darwin";

// The system's own folders of Windows: old links kept for old programs, and the folders of the system
// at the top of a drive. Opening them fails or confuses, so the picker leaves them out.
const windowsSystemNames = new Set(
  [
    "AppData",
    "Application Data",
    "Cookies",
    "Local Settings",
    "My Documents",
    "My Music",
    "My Pictures",
    "My Videos",
    "NetHood",
    "PrintHood",
    "Recent",
    "SendTo",
    "Start Menu",
    "Templates",
    "Documents and Settings",
    "System Volume Information",
    "Windows",
    "Program Files",
    "Program Files (x86)",
    "ProgramData",
    "PerfLogs",
    "Recovery",
    "Config.Msi",
    "MSOCache",
  ].map((name) => name.toLowerCase()),
);

// Only at the top of a drive and in the home folder. Elsewhere, "Templates" is a folder of the person.
export function hiddenOnWindows(folder: string, name: string, home: string): boolean {
  const at = win32.resolve(folder).toLowerCase();
  if (at !== win32.parse(at).root && at !== win32.resolve(home).toLowerCase()) return false;
  return windowsSystemNames.has(name.toLowerCase()) || /^ntuser/i.test(name);
}

// A name the person does not need to see: hidden folders and the system's own folders.
function hidden(folder: string, name: string): boolean {
  if (name.startsWith(".") || name.startsWith("$")) return true;
  if (process.platform === "win32") return hiddenOnWindows(folder, name, homedir());
  return onMac && hiddenOnMac(folder, name, homedir());
}

// On Windows, the old folders kept for old programs are links (junctions) that cannot be opened.
async function windowsLink(path: string): Promise<boolean> {
  if (process.platform !== "win32") return false;
  try {
    return (await lstat(path)).isSymbolicLink();
  } catch {
    return true;
  }
}

async function firstFolder(paths: readonly string[]): Promise<string | null> {
  for (const path of paths) if (await isFolder(path)) return path;
  return null;
}

// True when `path` answers as a folder before `ms` milliseconds. An empty card reader or a lost
// network drive can take long to answer.
async function answersInTime(path: string, ms: number): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<boolean>((done) => {
    timer = setTimeout(() => {
      done(false);
    }, ms);
  });
  const found = await Promise.race([isFolder(path), late]);
  clearTimeout(timer);
  return found;
}

let driveCache: { at: number; drives: Promise<FolderPlace[]> } | null = null;

// The drives of a Windows computer, such as C: and D:. Checked at most once a minute.
function drives(): Promise<FolderPlace[]> {
  if (process.platform !== "win32") return Promise.resolve([]);
  if (driveCache !== null && Date.now() - driveCache.at < 60_000) return driveCache.drives;
  const letters = "CDEFGHIJKLMNOPQRSTUVWXYZ".split("");
  const found = Promise.all(
    letters.map(async (letter) => ((await answersInTime(`${letter}:\\`, 1500)) ? letter : null)),
  ).then((list) =>
    list
      .filter((letter) => letter !== null)
      .map((letter): FolderPlace => ({ kind: "drive", path: `${letter}:\\`, name: `${letter}:` })),
  );
  driveCache = { at: Date.now(), drives: found };
  return found;
}

const documentsNames = (home: string, named: string | null | undefined): string[] => [
  ...(named === null || named === undefined ? [] : [named]),
  ...["Documents", "OneDrive/Documents", "Documentos", "OneDrive/Documentos"].map((name) => join(home, name)),
];

// The person's Documents, as the system names it: OneDrive may have moved it into the cloud.
export async function documentsFolder(): Promise<string> {
  const home = homedir();
  const names = documentsNames(home, (await systemFolders(home)).documents);
  return (await firstFolder(names)) ?? join(home, "Documents");
}

// Where the picker can start: home, Documents, Desktop and Downloads, as the system names them (also
// in other languages and in OneDrive), and the drives on Windows. The demo gets no drives.
export async function placesOf(roots: FolderRoots): Promise<FolderPlace[]> {
  const home = roots.home ?? homedir();
  const system = roots.home === null ? await systemFolders(home) : null;
  const pick = async (named: string | null | undefined, guesses: readonly string[]): Promise<string | null> =>
    firstFolder([
      ...(named === null || named === undefined ? [] : [named]),
      ...guesses.map((guess) => join(home, guess)),
    ]);
  const places: FolderPlace[] = [{ kind: "home", path: home, name: "" }];
  const documents = await firstFolder(documentsNames(home, system?.documents));
  if (documents !== null) places.push({ kind: "documents", path: documents, name: "" });
  const desktop = await pick(system?.desktop, [
    "Desktop",
    "OneDrive/Desktop",
    "Escritorio",
    "OneDrive/Escritorio",
    "Escriptori",
  ]);
  if (desktop !== null) places.push({ kind: "desktop", path: desktop, name: "" });
  const downloads = await pick(system?.downloads, ["Downloads", "Descargas", "Baixades"]);
  if (downloads !== null) places.push({ kind: "downloads", path: downloads, name: "" });
  if (roots.home === null) places.push(...(onMac ? await macPlaces(home) : await drives()));
  return places;
}

// Inside the demo's invented computer, or anywhere when there is none.
function allowed(roots: FolderRoots, folder: string): boolean {
  if (roots.home === null) return true;
  const back = relative(roots.home, folder);
  return back === "" || (!back.startsWith("..") && !isAbsolute(back));
}

// The folder at `path` (the home folder when none) and the folders inside it, sorted by name.
// A path must be absolute: a relative one would depend on where the server started.
export async function listFolder(roots: FolderRoots, path: string | null): Promise<FolderListing> {
  const wanted = path === null || path === "" ? (roots.home ?? homedir()) : path;
  if (!isAbsolute(wanted)) throw folderError("folder-missing");
  const folder = resolve(wanted);
  if (!allowed(roots, folder) || !(await isFolder(folder))) throw folderError("folder-missing");
  let names: string[];
  try {
    names = await readdir(folder);
  } catch (error) {
    throw folderError(isRefusedByMac(error) ? "not-allowed" : "cannot-read");
  }
  const checked = await Promise.all(
    names
      .filter((name) => !hidden(folder, name))
      .map(async (name): Promise<FolderItem | null> => {
        const full = join(folder, name);
        return (await isFolder(full)) && !(await windowsLink(full)) ? { name, path: full } : null;
      }),
  );
  const folders = checked
    .filter((item) => item !== null)
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base", numeric: true }));
  const parent = dirname(folder);
  return {
    path: folder,
    name: basename(folder) || folder,
    parent: parent === folder || (roots.home !== null && folder === resolve(roots.home)) ? null : parent,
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
export async function createFolder(roots: FolderRoots, parent: string, name: string): Promise<string> {
  if (!goodFolderName(name)) throw folderError("bad-name");
  if (!isAbsolute(parent)) throw folderError("folder-missing");
  const where = resolve(parent);
  if (!allowed(roots, where) || !(await isFolder(where))) throw folderError("folder-missing");
  const folder = join(where, name);
  try {
    await mkdir(folder);
  } catch (error) {
    if (isRefusedByMac(error)) throw folderError("not-allowed");
    throw folderError((error as NodeJS.ErrnoException).code === "EEXIST" ? "already-exists" : "cannot-write");
  }
  return folder;
}
