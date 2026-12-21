// Stops a process and its children: a gentle stop, then a hard one. Windows has no gentle signal
// for another process, so there `taskkill /T` stops the whole tree at once. Every wait is bounded.
const gracePeriodMs = 5_000;

export function stopProcessTree(pid: number, platform: NodeJS.Platform = process.platform): void {
  if (platform === "win32") {
    Bun.spawn(["taskkill", "/T", "/F", "/PID", String(pid)], { stdout: "ignore", stderr: "ignore" });
    return;
  }
  signalGroup(pid, "SIGTERM");
  setTimeout(() => {
    signalGroup(pid, "SIGKILL");
  }, gracePeriodMs).unref();
}

function signalGroup(pid: number, signal: NodeJS.Signals): void {
  try {
    process.kill(-pid, signal);
  } catch {
    // The group already ended.
  }
}
