// A crash of the supervisor leaves its server running, because the server leads its own process group.
// systemd ends both together, and launchd does not: the new supervisor would find the home taken and
// give up. So it first stops such a server.
import { readConfig } from "../config.ts";
import { runCommand } from "../platform/command.ts";
import { readLocalStatus, requestLocal } from "../platform/local-server.ts";
import type { CliContext } from "./command.ts";

export interface OrphanLook {
  readonly server: () => Promise<{ readonly pid: number; readonly supervised: boolean } | null>;
  // The parent of a process. 1 for one whose parent has ended.
  readonly parentOf: (pid: number) => Promise<number>;
  readonly quit: () => Promise<unknown>;
  readonly sleep: (ms: number) => Promise<void>;
}

const waits = 60;
const waitMs = 500;

export function orphanLook(context: CliContext): OrphanLook {
  const port = (): number => readConfig(context.env).port;
  return {
    server: () => readLocalStatus(port(), 2_000),
    parentOf: async (pid) => {
      const answer = await runCommand(["ps", "-o", "ppid=", "-p", String(pid)], { timeoutMs: 5_000 }).catch(
        () => null,
      );
      return Number(answer?.stdout.trim() ?? 0);
    },
    quit: () => requestLocal(port(), "quit"),
    sleep: context.system.sleep,
  };
}

// True when it stopped one. A server that a person runs in a Terminal has that Terminal as its parent.
export async function stopOrphan(look: OrphanLook): Promise<boolean> {
  const server = await look.server();
  if (server === null || server.supervised || (await look.parentOf(server.pid)) !== 1) return false;
  await look.quit();
  for (let wait = 0; wait < waits && (await look.server()) !== null; wait += 1) await look.sleep(waitMs);
  return true;
}
