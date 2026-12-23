// What the folder picker shows on a Mac: its disks and cloud folders, and no folder of the system.
import { readdir, realpath, stat } from "node:fs/promises";
import { join } from "node:path";
import type { FolderPlace } from "../../../shared/folders.ts";

const cloudNames: Readonly<Record<string, string>> = {
  GoogleDrive: "Google Drive",
  OneDrive: "OneDrive",
  Dropbox: "Dropbox",
};

// "OneDrive-Personal": the name of the program, and which account.
function cloudName(folder: string): string {
  const [program = "", ...account] = folder.split("-");
  const name = cloudNames[program] ?? program;
  return account.length === 0 ? name : `${name} (${account.join("-")})`;
}

const namesIn = async (folder: string): Promise<string[]> =>
  (await readdir(folder).catch((): string[] => [])).filter((name) => !name.startsWith(".")).sort();

// iCloud Drive, the folders of the other cloud programs, and the disks that are connected now. They live in
// folders that the picker hides. The disk of the computer itself shows as a link to the top.
export async function macPlaces(home: string, volumes = "/Volumes"): Promise<FolderPlace[]> {
  const place = (name: string, path: string): FolderPlace => ({ kind: "drive", path, name });
  const iCloud = join(home, "Library", "Mobile Documents", "com~apple~CloudDocs");
  const hasICloud = (await stat(iCloud).catch(() => null))?.isDirectory() === true;
  const storage = join(home, "Library", "CloudStorage");
  const clouds = (await namesIn(storage)).map((name) => place(cloudName(name), join(storage, name)));
  const disks = await Promise.all(
    (await namesIn(volumes)).map(async (name) => {
      const path = join(volumes, name);
      return (await realpath(path).catch(() => "/")) === "/" ? [] : [place(name, path)];
    }),
  );
  return [...(hasICloud ? [place("iCloud Drive", iCloud)] : []), ...clouds, ...disks.flat()];
}

const shownAtTop = new Set(["Users", "Volumes", "Applications"]);
// Finder shows such a folder as one file.
const packages = /\.(?:app|bundle|framework|photoslibrary|musiclibrary|tvlibrary)$/i;

export const hiddenOnMac = (folder: string, name: string, home: string): boolean =>
  packages.test(name) || (folder === home && name === "Library") || (folder === "/" && !shownAtTop.has(name));
