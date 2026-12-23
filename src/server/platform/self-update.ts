// Replaces the Agent Hub executable with the latest signed release, from Eva's self-update (MIT).
// Every step proves itself before the next one: the Ed25519 signature of SHA256SUMS with the key
// Agent Hub carries, the version that the signed file names, the checksum of the download, and a
// run of the new file. Only then does it take the old file's place, and the old file stays aside
// to roll back. A running file cannot be overwritten on Windows, but it can be renamed.
import { inTime } from "./in-time.ts";
import { chmodSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import {
  assetNameFor,
  checksumsFileName,
  parseChecksums,
  sha256Hex,
  signatureFileName,
  signedVersion,
  verifyChecksumsSignature,
} from "./release-files.ts";
import { UpdateError, type ReleaseSource } from "./release-source.ts";
import { isNewerVersion } from "./version-order.ts";

// What the latest release offers, after its signature matched.
export interface ReleaseCheck {
  readonly version: string;
  readonly checksums: ReadonlyMap<string, string>;
}

// Reads the signed list of the latest release. Throws an UpdateError when it is not signed by the
// key Agent Hub carries.
export async function checkRelease(source: ReleaseSource): Promise<ReleaseCheck> {
  const text = new TextDecoder().decode(await source.fetch(checksumsFileName));
  const signature = new TextDecoder().decode(await source.fetch(signatureFileName));
  if (!verifyChecksumsSignature(text, signature, source.publicKey)) {
    throw new UpdateError(
      "unsigned",
      "The latest release is not signed with the Agent Hub key. Nothing changed.",
    );
  }
  const version = signedVersion(text);
  if (version === null)
    throw new UpdateError("unsigned", "The latest release names no version. Nothing changed.");
  return { version, checksums: parseChecksums(text) };
}

// The Mac files can miss a release, because a problem on macOS holds no other system back. For a Mac, such a
// release is no update, and no error either.
function hasFileFor(check: ReleaseCheck, platform: NodeJS.Platform, arch: string): boolean {
  const asset = platform === "darwin" ? assetNameFor(platform, arch) : null;
  return asset === null || check.checksums.has(asset);
}

export function isUpdate(
  check: ReleaseCheck,
  currentVersion: string,
  platform: NodeJS.Platform = process.platform,
  arch: string = process.arch,
): boolean {
  return hasFileFor(check, platform, arch) && isNewerVersion(check.version, currentVersion);
}

/** The newest version that this computer can have, as the page and the command name it. */
export function newestFor(
  check: ReleaseCheck,
  currentVersion: string,
  platform: NodeJS.Platform = process.platform,
  arch: string = process.arch,
): string {
  return hasFileFor(check, platform, arch) ? check.version : currentVersion;
}

// Runs a file and returns what it prints for `version`, or null when it does not start.
export type VersionProbe = (path: string) => Promise<string | null>;

const probeTimeoutMs = 60_000;

export const systemVersionProbe: VersionProbe = async (path) => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((resolve) => {
    timer = setTimeout(resolve, probeTimeoutMs, null);
  });
  try {
    const child = Bun.spawn([path, "version"], {
      stdin: "ignore",
      stdout: "pipe",
      stderr: "ignore",
      windowsHide: true,
    });
    const ended = await Promise.race([child.exited, late]);
    if (ended === null) {
      child.kill();
      // The file must be free again before it is removed.
      await inTime(child.exited, null, 5_000);
      return null;
    }
    if (ended !== 0) return null;
    return (await new Response(child.stdout).text()).trim();
  } catch {
    return null;
  } finally {
    // A timer that stays keeps Agent Hub from ending, and the new version waits for that end.
    clearTimeout(timer);
  }
};

export interface InstallTarget {
  readonly executablePath: string;
  readonly platform: NodeJS.Platform;
  readonly arch: string;
}

// Downloads, checks and installs the release. Throws an UpdateError, with nothing changed, at the
// first step that fails.
export async function installRelease(
  source: ReleaseSource,
  check: ReleaseCheck,
  target: InstallTarget,
  probe: VersionProbe = systemVersionProbe,
): Promise<void> {
  const assetName = assetNameFor(target.platform, target.arch);
  if (assetName === null) throw new UpdateError("no_build", "No Agent Hub build exists for this computer.");
  const expected = check.checksums.get(assetName);
  if (expected === undefined) throw new UpdateError("no_build", `The latest release has no ${assetName}.`);
  const bytes = await source.fetch(assetName, check.version);
  if (sha256Hex(bytes) !== expected) {
    throw new UpdateError("unverified", `${assetName} does not match its signed checksum. Nothing changed.`);
  }
  // The leftovers of earlier tries go first, before this try writes its own file.
  const old = asideName(target.executablePath);
  // A unique name: an antivirus or a probe can still hold the file of an earlier try.
  const fresh = `${target.executablePath}.new-${String(Date.now())}`;
  try {
    writeFileSync(fresh, bytes);
    chmodSync(fresh, 0o755);
  } catch (error) {
    removeQuietly(fresh);
    throw new UpdateError("not_replaced", `The new version could not be saved: ${String(error)}`);
  }
  // A file that does not start on this computer must never take the old one's place.
  const printed = await probe(fresh);
  if (printed !== check.version) {
    removeQuietly(fresh);
    throw new UpdateError("not_starting", `The new version did not start here. Nothing changed.`);
  }
  try {
    await renameRetrying(target.executablePath, old);
  } catch (error) {
    removeQuietly(fresh);
    throw new UpdateError("not_replaced", `The old version could not move aside: ${String(error)}`);
  }
  try {
    await renameRetrying(fresh, target.executablePath);
  } catch (error) {
    // Roll back: the old file comes back to its place.
    try {
      await renameRetrying(old, target.executablePath);
    } catch {
      // Nothing more can be done here: the old file waits beside, and the next start of the
      // install script or an update puts a program back.
    }
    removeQuietly(fresh);
    throw new UpdateError(
      "not_replaced",
      `The new version could not take the old one's place: ${String(error)}`,
    );
  }
}

// Windows refuses a rename for a moment while an antivirus reads the file, such as a file that just
// ran for the first time.
async function renameRetrying(from: string, to: string, attempts = 10): Promise<void> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      renameSync(from, to);
      return;
    } catch (error) {
      if (attempt >= attempts) throw error;
      await Bun.sleep(attempt * 200);
    }
  }
}

function removeQuietly(path: string): void {
  try {
    rmSync(path, { force: true });
  } catch {
    // Held for a moment: the next update removes it with the other leftovers.
  }
}

// Where the old executable goes. Windows cannot remove a running file, and the supervisor may
// still run the file from before the last update. So `.old` can stay, and the old executable then
// gets a unique name. Each update removes the leftovers that it can.
export function asideName(executablePath: string, now: () => number = Date.now): string {
  const old = `${executablePath}.old`;
  const folder = dirname(executablePath);
  const leftover = `${basename(old)}-`;
  let names: string[] = [];
  try {
    names = readdirSync(folder);
  } catch {
    // Removing the leftovers is a courtesy: the update goes on without it.
  }
  // Only the names that this function gives: never a file of the person's own.
  const fresh = `${basename(executablePath)}.new-`;
  const ours = (each: string, start: string): boolean =>
    each.startsWith(start) && /^\d+$/.test(each.slice(start.length));
  for (const name of names.filter((each) => ours(each, leftover) || ours(each, fresh))) {
    try {
      rmSync(join(folder, name), { force: true });
    } catch {
      // Still running: the next update tries again.
    }
  }
  try {
    rmSync(old, { force: true });
    return old;
  } catch {
    return `${old}-${String(now())}`;
  }
}
