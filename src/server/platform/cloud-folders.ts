// Finds the folders that Google Drive, OneDrive and Dropbox keep online, from what each program says in
// its own settings. A folder counts only when it is there. Reads only, and gives nothing on any doubt.
import { Database } from "bun:sqlite";
import { copyFile, mkdtemp, readdir, readFile, rm, stat } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join, posix } from "node:path";
import { z } from "zod";
import { mountsOf, type Mount } from "./mounts.ts";
import type { WindowsFacts } from "./windows-facts.ts";

export interface CloudFolder {
  readonly program: "google-drive" | "onedrive" | "dropbox";
  readonly path: string;
}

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
  const parsed = z.record(z.string(), z.unknown()).safeParse(json(text));
  if (!parsed.success) return [];
  return Object.values(parsed.data).flatMap((account) => {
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

const text = (path: string): Promise<string | null> => readFile(path, "utf8").catch(() => null);

async function isFolder(path: string): Promise<boolean> {
  return (await stat(path).catch(() => null))?.isDirectory() === true;
}

const DriveRoot = z.object({ path: z.string().min(1) });

// The folders of this computer that Google Drive keeps in step (its "mirror" way). Its list is a
// database in use, so this reads a copy of it.
export async function mirroredDrives(database: string): Promise<string[]> {
  const work = await mkdtemp(join(tmpdir(), "agenthub-drive-"));
  try {
    const copy = join(work, "roots.db");
    await copyFile(database, copy);
    await copyFile(`${database}-wal`, `${copy}-wal`).catch(() => undefined);
    const opened = new Database(copy);
    try {
      return opened
        .query("SELECT last_seen_absolute_path AS path FROM roots")
        .all()
        .flatMap((row) => {
          const found = DriveRoot.safeParse(row);
          return found.success ? [found.data.path.replace(/^\\\\\?\\/, "")] : [];
        });
    } finally {
      opened.close();
    }
  } catch {
    return [];
  } finally {
    await rm(work, { recursive: true, force: true }).catch(() => undefined);
  }
}

async function windowsClouds(env: Env, facts: WindowsFacts): Promise<CloudFolder[]> {
  const oneDrive = facts.oneDrive.map((path): CloudFolder => ({ program: "onedrive", path }));
  const infos = [env["APPDATA"], env["LOCALAPPDATA"]].filter((folder) => folder !== undefined);
  const dropbox = await Promise.all(
    infos.map(async (folder) => dropboxPaths((await text(join(folder, "Dropbox", "info.json"))) ?? "")),
  );
  const local = env["LOCALAPPDATA"];
  const mirrored =
    local === undefined
      ? []
      : await mirroredDrives(join(local, "Google", "DriveFS", "root_preference_sqlite.db"));
  const streamed = await Promise.all(
    facts.driveFs.flatMap(driveMounts).map(async (mount) => {
      const names = await readdir(mount).catch(() => []);
      return driveFolders(names).map((name) => join(mount, name));
    }),
  );
  return [
    ...[...streamed.flat(), ...mirrored].map((path): CloudFolder => ({ program: "google-drive", path })),
    ...oneDrive,
    ...dropbox.flat().map((path): CloudFolder => ({ program: "dropbox", path })),
  ];
}

async function linuxClouds(home: string): Promise<CloudFolder[]> {
  const dropbox = dropboxPaths((await text(join(home, ".dropbox", "info.json"))) ?? "");
  // The settings file is optional. What the program knows after its first sign-in is not.
  const settings = join(home, ".config", "onedrive");
  const signedIn = (await stat(join(settings, "refresh_token")).catch(() => null)) !== null;
  const oneDrive = signedIn ? [oneDriveSyncDir((await text(join(settings, "config"))) ?? "", home)] : [];
  return [
    ...mountedClouds(await mountsOf()),
    ...oneDrive.map((path): CloudFolder => ({ program: "onedrive", path })),
    ...dropbox.map((path): CloudFolder => ({ program: "dropbox", path })),
  ];
}

// `facts` is null on Linux. Each folder comes once.
export async function cloudFolders(
  env: Env,
  facts: WindowsFacts | null,
  home: string = homedir(),
): Promise<CloudFolder[]> {
  const found = facts === null ? await linuxClouds(home) : await windowsClouds(env, facts);
  const there = await Promise.all(found.map((each) => isFolder(each.path)));
  const seen = new Set<string>();
  return found.filter((each, index) => {
    if (there[index] !== true || seen.has(each.path)) return false;
    seen.add(each.path);
    return true;
  });
}
