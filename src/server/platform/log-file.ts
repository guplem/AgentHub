// The log of the supervisor and the server. The start at login has no window, so their output
// goes to this file. A file past the limit moves to `<name>.1` at the next start.
import { closeSync, mkdirSync, openSync, renameSync, statSync, writeSync } from "node:fs";
import { dirname } from "node:path";

const limitBytes = 5 * 1024 * 1024;

export interface LogFile {
  // The open file, for the output of a child.
  readonly fd: number;
  readonly line: (text: string) => void;
  readonly close: () => void;
}

export function openLogFile(path: string, now: () => Date = () => new Date()): LogFile {
  mkdirSync(dirname(path), { recursive: true });
  try {
    if (statSync(path).size > limitBytes) renameSync(path, `${path}.1`);
  } catch {
    // No log yet, or Windows holds it for a moment: keep writing to it.
  }
  const fd = openSync(path, "a");
  let open = true;
  return {
    fd,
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
