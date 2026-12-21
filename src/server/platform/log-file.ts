// The log of the supervisor and the server. The start at login has no window, so their output
// goes to this file. Past the limit, it moves to `<name>.1` before the next start of the server.
import { closeSync, mkdirSync, openSync, renameSync, statSync, writeSync } from "node:fs";
import { dirname } from "node:path";

const limitBytes = 5 * 1024 * 1024;

export interface LogFile {
  // The open file, for the output of the server. Call it before each start: it rolls the file over.
  readonly fd: () => number;
  readonly line: (text: string) => void;
  readonly close: () => void;
}

function openRolled(path: string): number {
  try {
    if (statSync(path).size > limitBytes) renameSync(path, `${path}.1`);
  } catch {
    // No log yet, or Windows holds it for a moment: keep writing to it.
  }
  return openSync(path, "a");
}

export function openLogFile(path: string, now: () => Date = () => new Date()): LogFile {
  mkdirSync(dirname(path), { recursive: true });
  let fd = openRolled(path);
  let open = true;
  return {
    fd: () => {
      if (!open) return fd;
      try {
        if (statSync(path).size > limitBytes) {
          closeSync(fd);
          fd = openRolled(path);
        }
      } catch {
        // Keep the file that is open.
      }
      return fd;
    },
    line: (text) => {
      if (!open) return;
      try {
        writeSync(fd, `${now().toISOString()} ${text}\n`);
      } catch {
        // A full disk must not stop the supervisor.
      }
    },
    close: () => {
      if (!open) return;
      open = false;
      closeSync(fd);
    },
  };
}
