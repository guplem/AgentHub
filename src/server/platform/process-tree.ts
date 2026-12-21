// Stops a process and its children: a gentle stop, then a hard one. Windows has no gentle signal
// for another process, so there `taskkill /T` stops the whole tree at once. Every wait is bounded.
const taskkillTimeoutMs = 10_000;

// Hard-stops the whole tree. On Linux the process must lead its own group (spawned detached).
export async function killProcessTree(
  pid: number,
  platform: NodeJS.Platform = process.platform,
): Promise<void> {
  if (platform === "win32") {
    const taskkill = Bun.spawn(["taskkill", "/T", "/F", "/PID", String(pid)], {
      stdout: "ignore",
      stderr: "ignore",
      windowsHide: true,
    });
    await Promise.race([taskkill.exited, Bun.sleep(taskkillTimeoutMs)]);
    return;
  }
  signalGroup(pid, "SIGKILL");
}

// Asks the whole group to stop. False when the group already ended.
export function signalGroup(pid: number, signal: NodeJS.Signals): boolean {
  try {
    process.kill(-pid, signal);
    return true;
  } catch {
    return false;
  }
}
