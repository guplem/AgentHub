// Finds the folders that Google Drive, OneDrive and Dropbox keep online, from what each program says in
// its own settings. Settings stay behind after a program is gone, so they count only while the program
// runs. Reads only.
import { Database } from "bun:sqlite";
import { access, copyFile, mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { basename, join, posix } from "node:path";
import { z } from "zod";
import { cloudStorage, iCloudFolders, macRunning } from "./mac-facts.ts";
import { mountsOf, type Mount } from "./mounts.ts";
import type { RunCommand } from "./command.ts";
import type { WindowsFacts } from "./windows-facts.ts";

export const cloudPrograms = ["google-drive", "onedrive", "dropbox", "icloud"] as const;
export type CloudProgram = (typeof cloudPrograms)[number];

export interface CloudFolder {
  readonly program: CloudProgram;
  readonly path: string;
}

// The folders of each program. Null when nobody can tell now, such as before the program has started.
// iCloud Drive is only on a Mac.
export type CloudReport = Readonly<
  Record<Exclude<CloudProgram, "icloud">, readonly string[] | null> & { icloud?: readonly string[] | null }
>;

type Env = Readonly<Record<string, string | undefined>>;

const json = (text: string): unknown => {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
};

// Dropbox writes one entry for each account: {"personal": {"path": "..."}, "business": {...}}.
export function dropboxPaths(text: string): string[] {
  // A file that is written right now is broken for a moment: the error says that nobody can tell.
  const parsed = z.record(z.string(), z.unknown()).parse(json(text));
  return Object.values(parsed).flatMap((account) => {
    const found = z.object({ path: z.string().min(1) }).safeParse(account);
    return found.success ? [found.data.path] : [];
  });
}

// The OneDrive program for Linux keeps `sync_dir = "~/OneDrive"` in its settings. That is also its
// folder when the settings do not say.
export function oneDriveSyncDir(text: string, home: string): string {
  const value = /^\s*sync_dir\s*=\s*"([^"]+)"/m.exec(text)?.[1] ?? "~/OneDrive";
  return value.startsWith("~/") ? posix.join(home, value.slice(2)) : value;
}

const DrivePreferences = z.object({
  per_account_preferences: z.array(z.object({ value: z.object({ mount_point_path: z.string().min(1) }) })),
});

// Where Google Drive shows its files: the letter of a drive, such as "G", or a folder.
export function driveMounts(preferences: string): string[] {
  const parsed = DrivePreferences.safeParse(json(preferences));
  if (!parsed.success) return [];
  return parsed.data.per_account_preferences.map(({ value }) =>
    /^[a-z]:?\\?$/i.test(value.mount_point_path)
      ? `${value.mount_point_path.slice(0, 1).toUpperCase()}:\\`
      : value.mount_point_path,
  );
}

// The names of "My Drive" in the languages of the app. The person can write there; the other folders
// beside it belong to a team or to another computer.
const myDrive = new Set(["my drive", "mi unidad", "la meva unitat", "el meu drive"]);

// True for the top of a real Google Drive. Another disk can have its letter by now.
export const isDrive = (names: readonly string[]): boolean =>
  names.some((name) => name === ".shortcut-targets-by-id" || myDrive.has(name.toLowerCase()));

// The folders of a Google Drive, the person's own one first.
export function driveFolders(names: readonly string[]): string[] {
  const own = (name: string): number => (myDrive.has(name.toLowerCase()) ? 0 : 1);
  return names.filter((name) => !/^[.$]/.test(name)).sort((a, b) => own(a) - own(b));
}

const mountPrograms: Readonly<Record<string, CloudFolder["program"]>> = {
  "fuse.onedriver": "onedrive",
  "fuse.google-drive-ocamlfuse": "google-drive",
};

export function mountedClouds(mounts: readonly Mount[]): CloudFolder[] {
  return mounts.flatMap((mount) => {
    const program = mountPrograms[mount.type];
    return program === undefined ? [] : [{ program, path: mount.at }];
  });
}

// The text of a settings file. Undefined when there is none. Any other error is an error.
async function text(path: string): Promise<string | undefined> {
  try {
    return await readFile(path, "utf8");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    throw error;
  }
}

const DriveRoot = z.object({ path: z.string().min(1) });

// Where Google Drive keeps the whole "My Drive" as a folder of this computer (its "mirror" way). Its
// other rows can be folders whose photos alone go online, so they do not count. The list is a database
// in use, so this reads a copy of it.
export async function mirroredDrives(database: string): Promise<string[]> {
  const work = await mkdtemp(join(tmpdir(), "agenthub-drive-"));
  try {
    const copy = join(work, "roots.db");
    try {
      await copyFile(database, copy);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
      throw error;
    }
    await copyFile(`${database}-wal`, `${copy}-wal`).catch(() => undefined);
    const opened = new Database(copy);
    try {
      return opened
        .query("SELECT last_seen_absolute_path AS path FROM roots WHERE is_my_drive = 1")
        .all()
        .flatMap((row) => {
          const found = DriveRoot.safeParse(row);
          return found.success ? [found.data.path.replace(/^\\\\\?\\/, "")] : [];
        });
    } finally {
      opened.close();
    }
  } finally {
    await rm(work, { recursive: true, force: true }).catch(() => undefined);
  }
}

async function streamedDrives(facts: WindowsFacts): Promise<string[]> {
  const found: string[] = [];
  for (const mount of facts.driveFs.flatMap(driveMounts)) {
    // Throws while the drive is not there yet: nobody can tell then.
    const names = await readdir(mount);
    if (names.length === 0) throw new Error("Google Drive has not filled its drive yet.");
    if (isDrive(names)) found.push(...driveFolders(names).map((name) => join(mount, name)));
  }
  return found;
}

// The folders of a program that runs. A program with no folder in its settings has none, also while it
// does not run.
async function ask(runs: boolean, folders: () => Promise<string[]>): Promise<string[] | null> {
  try {
    const found = [...new Set(await folders())];
    return found.length === 0 || runs ? found : null;
  } catch {
    return null;
  }
}

export async function windowsClouds(env: Env, facts: WindowsFacts): Promise<CloudReport> {
  const runs = (name: string): boolean => facts.running.some((each) => each.toLowerCase() === name);
  const roaming = env["APPDATA"] ?? "";
  const local = env["LOCALAPPDATA"] ?? "";
  return {
    "google-drive": await ask(runs("googledrivefs"), async () => [
      ...(await streamedDrives(facts)),
      ...(await mirroredDrives(join(local, "Google", "DriveFS", "root_preference_sqlite.db"))),
    ]),
    onedrive: await ask(runs("onedrive"), () => Promise.resolve([...facts.oneDrive])),
    dropbox: await ask(runs("dropbox"), async () => {
      const files = [roaming, local].map((folder) => text(join(folder, "Dropbox", "info.json")));
      return (await Promise.all(files)).flatMap((each) => (each === undefined ? [] : dropboxPaths(each)));
    }),
  };
}

// A folder that is not mounted now may only be late.
const orUnknown = (paths: string[]): string[] | null => (paths.length === 0 ? null : paths);

const runningOnLinux = async (): Promise<string[]> => {
  const names = (await readdir("/proc")).filter((name) => /^\d+$/.test(name));
  const found = await Promise.all(
    names.map((name) => readFile(`/proc/${name}/comm`, "utf8").catch(() => "")),
  );
  return found.map((name) => name.trim());
};

export async function linuxClouds(
  home: string = homedir(),
  running: () => Promise<readonly string[]> = runningOnLinux,
): Promise<CloudReport> {
  const names = await running().catch((): readonly string[] => []);
  const mounted = mountedClouds(await mountsOf());
  const mounts = (program: CloudProgram): string[] =>
    mounted.filter((each) => each.program === program).map((each) => each.path);
  const settings = join(home, ".config", "onedrive");
  const oneDrive = await ask(names.includes("onedrive"), async () => {
    // The settings file is optional. What the program keeps after a sign-in is not.
    const signedIn = await access(join(settings, "refresh_token")).then(
      () => true,
      () => false,
    );
    return signedIn ? [oneDriveSyncDir((await text(join(settings, "config"))) ?? "", home)] : [];
  });
  return {
    "google-drive": orUnknown(mounts("google-drive")),
    onedrive:
      mounts("onedrive").length > 0
        ? [...mounts("onedrive"), ...(oneDrive ?? [])]
        : names.includes("onedrive")
          ? oneDrive
          : null,
    dropbox: await ask(names.includes("dropbox"), async () =>
      dropboxPaths((await text(join(home, ".dropbox", "info.json"))) ?? "{}"),
    ),
  };
}

// A Mac keeps the folders of these programs under ~/Library/CloudStorage. Google Drive can also keep the
// whole "My Drive" as a folder of the person.
export async function macClouds(home: string = homedir(), run?: RunCommand): Promise<CloudReport> {
  const names = await macRunning(run);
  const icloud = await iCloudFolders(home, run).catch(() => null);
  const drives = join(home, "Library/Application Support/Google/DriveFS/root_preference_sqlite.db");
  return {
    icloud,
    "google-drive": await ask(names.includes("Google Drive"), async () => [
      ...(await cloudStorage(home, "GoogleDrive")),
      ...(await mirroredDrives(drives)),
    ]),
    onedrive: await ask(names.includes("OneDrive"), () => cloudStorage(home, "OneDrive")),
    dropbox: await ask(names.includes("Dropbox"), async () => [
      ...dropboxPaths((await text(join(home, ".dropbox", "info.json"))) ?? "{}"),
      ...(await cloudStorage(home, "Dropbox")),
    ]),
  };
}

// True for the top of a Google Drive under ~/Library/CloudStorage. It takes no files: its folders do.
export const isDriveTop = (path: string, platform: NodeJS.Platform = process.platform): boolean =>
  platform === "darwin" && basename(path).startsWith("GoogleDrive-");

// The folder of the person in such a top. macOS can ask the person before a program looks inside, so this
// waits until the person chooses a place.
export async function ownFolderOf(
  path: string,
  platform: NodeJS.Platform = process.platform,
): Promise<string> {
  if (!isDriveTop(path, platform)) return path;
  const names = await readdir(path).catch((): string[] => []);
  const [own] = isDrive(names) ? driveFolders(names) : [];
  return own === undefined ? path : join(path, own);
}
