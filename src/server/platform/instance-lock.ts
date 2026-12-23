/**
 * One core process for each instance home. The lock is a
 * file that holds the owner's pid, the boot id on Linux and macOS, and a `heartbeat` line. It is created
 * exclusively, and a lock whose owner no longer runs is taken over, so a crash never blocks the
 * next start. The live core touches the file at each beat, so a start can tell its from a reused pid.
 */
import { mkdirSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
// A start found another Agent Hub that runs with the same data home.
export class InstanceLockedError extends Error {}

export interface InstanceLock {
  release(): void;
}

/** What tells whether the holder of a lock still runs. */
export interface LockProbe {
  /** This boot's id, or null where the platform gives none. */
  readonly bootId: string | null;
  readonly isProcessAlive: (pid: number) => boolean;
}

export interface LockOwner extends LockProbe {
  readonly pid: number;
  readonly sleep: (ms: number) => Promise<void>;
  /** How often the live core touches its lock. */
  readonly heartbeatMs?: number;
  /** How long a lock with no touch must stay still before a start takes it over. */
  readonly staleAfterMs?: number;
  /** The timer seam; the default is the global `setInterval`. */
  readonly setInterval?: (tick: () => void, ms: number) => { stop(): void };
  /** Runs once when another core took this core's lock over. */
  readonly onLost?: () => void;
}

interface LockHolder {
  readonly pid: number;
  readonly bootId: string | null;
}

const linuxBootIdPath = "/proc/sys/kernel/random/boot_id";
const heartbeatLine = "heartbeat";
const defaultHeartbeatMs = 5_000;
const defaultStaleAfterMs = 60_000;

export async function acquireInstanceLock(lockPath: string, owner: LockOwner): Promise<InstanceLock> {
  const heartbeatMs = owner.heartbeatMs ?? defaultHeartbeatMs;
  // A first start has no state folder yet, and a missing folder must not read as a held lock.
  mkdirSync(dirname(lockPath), { recursive: true });
  if (!tryCreate(lockPath, owner)) await takeOver(lockPath, owner, heartbeatMs);

  const heartbeat = (owner.setInterval ?? unrefInterval)(() => {
    const holder = readHolder(lockPath);
    if (holder !== null && holder.pid !== owner.pid) {
      // A core that stalled for a whole watch lost its lock. Two cores must never run on one home.
      heartbeat.stop();
      owner.onLost?.();
      return;
    }
    try {
      // A lock that something removed, such as a cleaning tool, comes back: else a second start
      // would take the home while this one runs.
      if (holder === null) tryCreate(lockPath, owner);
      const now = new Date();
      utimesSync(lockPath, now, now);
    } catch {
      // The next beat tries again.
    }
  }, heartbeatMs);
  let released = false;
  return {
    release() {
      if (released) return;
      released = true;
      heartbeat.stop();
      // A core that lost its lock to a takeover must not delete the lock of the new core.
      if (readHolder(lockPath)?.pid === owner.pid) rmSync(lockPath, { force: true });
    },
  };
}

// Takes over a lock whose holder no longer runs. Throws when a live Agent Hub holds it.
async function takeOver(lockPath: string, owner: LockOwner, heartbeatMs: number): Promise<void> {
  const before = lockState(lockPath);
  const holder = readHolder(lockPath);
  if (
    holder !== null &&
    holder.pid !== owner.pid &&
    isHolderRunning(holder, owner) &&
    (await holderBeats(lockPath, before, owner, heartbeatMs))
  ) {
    throw new InstanceLockedError(
      `Another Agent Hub (pid ${String(holder.pid)}) already runs with this home folder.`,
    );
  }
  // Two starts can find the same stale lock. Only the one that creates the takeover file may remove
  // it, so the second one never deletes the new lock of the first.
  const takeover = `${lockPath}.takeover`;
  removeStaleTakeover(takeover, owner.staleAfterMs ?? defaultStaleAfterMs);
  if (!createExclusive(takeover, `${String(owner.pid)}\n`)) {
    throw new InstanceLockedError("Another Agent Hub started with this home folder at the same moment.");
  }
  try {
    const after = lockState(lockPath);
    if (after !== null && after !== before) {
      throw new InstanceLockedError("Another Agent Hub started with this home folder at the same moment.");
    }
    rmSync(lockPath, { force: true });
    if (!tryCreate(lockPath, owner)) {
      throw new InstanceLockedError("Another Agent Hub started with this home folder at the same moment.");
    }
  } finally {
    rmSync(takeover, { force: true });
  }
}

// A takeover file stays only when a start died in the middle of one. Its age compares with the
// clock, which can step, but the worst case is the race that the file guards against.
function removeStaleTakeover(takeover: string, staleAfterMs: number): void {
  try {
    if (Date.now() - statSync(takeover).mtimeMs > staleAfterMs) rmSync(takeover, { force: true });
  } catch {
    // No takeover file.
  }
}

function unrefInterval(tick: () => void, ms: number): { stop(): void } {
  const handle = setInterval(tick, ms);
  // The heartbeat alone must not keep Agent Hub running after its work ends.
  handle.unref();
  return {
    stop() {
      clearInterval(handle);
    },
  };
}

/** True when a process with this pid exists. */
export function isProcessAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "EPERM";
  }
}

function macBootId(): string | null {
  try {
    const answer = Bun.spawnSync(["/usr/sbin/sysctl", "-n", "kern.bootsessionuuid"], { timeout: 5_000 });
    const bootId = answer.stdout.toString().trim();
    return answer.exitCode === 0 && bootId.length > 0 ? bootId : null;
  } catch {
    return null;
  }
}

/** The id of this boot on Linux and macOS, or null elsewhere and when nothing tells it. */
export function readBootId(platform: NodeJS.Platform, bootIdPath: string = linuxBootIdPath): string | null {
  if (platform === "darwin") return macBootId();
  if (platform !== "linux") return null;
  try {
    const bootId = readFileSync(bootIdPath, "utf-8").trim();
    return bootId.length > 0 ? bootId : null;
  } catch {
    return null;
  }
}

// True when the holder touched its lock lately. For a message only: it compares with the clock.
export function isLockFresh(lockPath: string, nowMs: number, maxAgeMs = 3 * defaultHeartbeatMs): boolean {
  try {
    return nowMs - statSync(lockPath).mtimeMs <= maxAgeMs;
  } catch {
    return false;
  }
}

/** The pid of the Agent Hub that holds the lock now, or null when none runs. */
export function runningInstancePid(lockPath: string, probe: LockProbe): number | null {
  const holder = readHolder(lockPath);
  return holder !== null && isHolderRunning(holder, probe) ? holder.pid : null;
}

/**
 * After a reboot, an unrelated process can have the old pid. The boot id tells such a lock
 * apart: without this check, Agent Hub exits with code 3 and the supervisor never starts it again.
 */
function isHolderRunning(holder: LockHolder, probe: LockProbe): boolean {
  if (holder.bootId !== null && probe.bootId !== null && holder.bootId !== probe.bootId) return false;
  return probe.isProcessAlive(holder.pid);
}

/**
 * After a crash, another process can get the old pid: on Windows after a power loss, which gives
 * no boot id, and on Linux by pid reuse.
 * Only a live Agent Hub touches its lock. The watch compares one file time with the next, never with
 * the clock: a clock step cannot make a live lock look stale.
 */
async function holderBeats(
  lockPath: string,
  first: string | null,
  owner: LockOwner,
  heartbeatMs: number,
): Promise<boolean> {
  const beats = Math.ceil((owner.staleAfterMs ?? defaultStaleAfterMs) / heartbeatMs);
  for (let beat = 0; beat < beats; beat += 1) {
    await owner.sleep(heartbeatMs);
    const now = lockState(lockPath);
    if (now === null) return false;
    if (now !== first) return true;
  }
  return false;
}

/** The lock's content and file time, or null when the lock is gone. */
function lockState(lockPath: string): string | null {
  try {
    return `${String(statSync(lockPath).mtimeMs)}\n${readFileSync(lockPath, "utf-8")}`;
  } catch {
    return null;
  }
}

function tryCreate(lockPath: string, owner: LockOwner): boolean {
  return createExclusive(lockPath, `${String(owner.pid)}\n${owner.bootId ?? ""}\n${heartbeatLine}\n`);
}

// False when the file exists. Any other error, such as a folder with no write right or a full
// disk, throws: it must never read as "another Agent Hub runs".
function createExclusive(path: string, content: string): boolean {
  try {
    writeFileSync(path, content, { flag: "wx" });
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") return false;
    throw error;
  }
}

function readHolder(lockPath: string): LockHolder | null {
  try {
    const [pidLine = "", bootIdLine = ""] = readFileSync(lockPath, "utf-8").split("\n");
    const pid = Number.parseInt(pidLine.trim(), 10);
    if (!Number.isSafeInteger(pid) || pid <= 0) return null;
    const bootId = bootIdLine.trim();
    return { pid, bootId: bootId.length > 0 ? bootId : null };
  } catch {
    return null;
  }
}
