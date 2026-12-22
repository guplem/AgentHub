// What a Mac says about its disks and its cloud folders. Reads only, with programs that come with
// macOS. On any doubt the answer is null: two places then count as one disk.
import { readdir } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import { runCommand, type RunCommand } from "./command.ts";

const stepMs = 10_000;

async function answer(run: RunCommand, argv: readonly string[]): Promise<string | null> {
  const result = await run(argv, { timeoutMs: stepMs }).catch(() => null);
  return result?.exitCode === 0 ? result.stdout : null;
}

// The device of the last line of `df -P`: "/dev/disk3s5  100  50  50  50%  /Volumes/My disk".
export function deviceOf(text: string): string | null {
  const line = text.trimEnd().split("\n").at(-1) ?? "";
  return /^(.+?)\s+\d+\s+-?\d+\s+-?\d+\s+\d+%\s/.exec(line)?.[1] ?? null;
}

const DiskInfo = z.object({
  ParentWholeDisk: z.string().min(1),
  BusProtocol: z.string().optional(),
  VirtualOrPhysical: z.string().optional(),
  APFSPhysicalStores: z.array(z.object({ APFSPhysicalStore: z.string().min(1) })).optional(),
});

// Turns the property list of `diskutil info` into JSON, and tells the disk behind a volume. An APFS
// volume is on the disk of its store. Null for a disk image, which is a file on some other disk, and
// for a volume on several disks.
export function wholeDisk(json: string): { readonly disk: string } | { readonly store: string } | null {
  let value: unknown;
  try {
    value = JSON.parse(json);
  } catch {
    return null;
  }
  const parsed = DiskInfo.safeParse(value);
  if (!parsed.success) return null;
  const { ParentWholeDisk, BusProtocol, VirtualOrPhysical, APFSPhysicalStores } = parsed.data;
  if (BusProtocol === "Disk Image") return null;
  if (APFSPhysicalStores !== undefined) {
    const [store, more] = APFSPhysicalStores;
    return store === undefined || more !== undefined ? null : { store: store.APFSPhysicalStore };
  }
  return VirtualOrPhysical === "Virtual" ? null : { disk: ParentWholeDisk };
}

async function diskInfo(run: RunCommand, device: string): Promise<ReturnType<typeof wholeDisk>> {
  const script = 'diskutil info -plist "$1" | plutil -convert json -o - -';
  return wholeDisk((await answer(run, ["sh", "-c", script, "sh", device])) ?? "");
}

export async function macDiskOf(path: string, run: RunCommand = runCommand): Promise<string | null> {
  const device = deviceOf((await answer(run, ["df", "-P", path])) ?? "");
  if (device === null) return null;
  // A network folder: "//ana@nas/copies". Two folders of one server can be on one disk.
  if (device.startsWith("//")) {
    const [server = ""] = device.replace(/^\/\/(?:[^/@]*@)?/, "").split("/");
    return `network:${server.toLowerCase()}`;
  }
  if (!device.startsWith("/dev/")) return null;
  const found = await diskInfo(run, device);
  if (found === null) return null;
  if ("disk" in found) return `disk:${found.disk}`;
  // The store itself can be in a disk image.
  const store = await diskInfo(run, `/dev/${found.store}`);
  return store !== null && "disk" in store ? `disk:${store.disk}` : null;
}

const MobileMe = z.object({
  Accounts: z.array(
    z.object({
      Services: z
        .array(z.object({ Name: z.string().optional(), Enabled: z.unknown().optional() }))
        .optional(),
    }),
  ),
});

// Whether iCloud Drive is on for this person, from the settings of their Apple account.
export function iCloudDriveIsOn(json: string): boolean {
  const parsed = MobileMe.safeParse(json.trim() === "" ? {} : JSON.parse(json));
  if (!parsed.success) return false;
  return parsed.data.Accounts.some((account) =>
    (account.Services ?? []).some(
      ({ Name, Enabled }) => Name === "MOBILE_DOCUMENTS" && (Enabled === true || Enabled === 1),
    ),
  );
}

// iCloud Drive, and Documents and Desktop when macOS marks them as kept there. Off or no account: none. Null when
// nothing tells.
export async function iCloudFolders(
  home = homedir(),
  run: RunCommand = runCommand,
): Promise<string[] | null> {
  const settings = await answer(run, [
    "sh",
    "-c",
    "defaults export MobileMeAccounts - | plutil -convert json -o - -",
  ]);
  if (settings === null) return null;
  if (!iCloudDriveIsOn(settings)) return [];
  const found = [join(home, "Library", "Mobile Documents", "com~apple~CloudDocs")];
  for (const name of ["Documents", "Desktop"]) {
    const folder = join(home, name);
    if ((await answer(run, ["xattr", "-p", "com.apple.icloud.desktop", folder])) !== null) found.push(folder);
  }
  return found;
}

// The folders that the programs keep under ~/Library/CloudStorage: "GoogleDrive-ana@example.com",
// "OneDrive-Personal", "Dropbox". Only the names are read: to look inside, macOS asks the person.
export async function cloudStorage(home: string, start: string): Promise<string[]> {
  const root = join(home, "Library", "CloudStorage");
  const names = await readdir(root).catch((error: unknown) => {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  });
  // After a new sign-in, a program can leave the old folder behind as "... (9-9-24 10:05)".
  const isOld = /\(.*\)$/;
  return names
    .filter((name) => (name === start || name.startsWith(`${start}-`)) && !isOld.test(name))
    .map((name) => join(root, name));
}

export async function macRunning(run: RunCommand = runCommand): Promise<string[]> {
  const text = await answer(run, ["ps", "-axco", "comm="]);
  return text === null ? [] : text.split("\n").map((name) => name.trim());
}

// macOS asks the person before a program opens Documents, Desktop, Downloads or another disk. After a no,
// each try fails with this error, and only the person can change it.
export const isRefusedByMac = (error: unknown, platform: NodeJS.Platform = process.platform): boolean =>
  platform === "darwin" && (error as NodeJS.ErrnoException | null)?.code === "EPERM";
