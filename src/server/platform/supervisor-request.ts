// How the command line reaches the supervisor, which has no window and, on Windows, no signal
// that another process could send: one small file per request in a folder of the state folder,
// which the supervisor reads each second. "stop" ends the supervisor and the server, also during
// the wait after a crash. "restart" starts the server again, such as after a taken port.
// One file per request, so two requests never overwrite each other, and a file that Windows
// holds for a moment is never read twice.
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { writeFileAtomic } from "../state/files.ts";

const SupervisorRequest = z.object({ action: z.enum(["stop", "restart"]), at: z.string() });
export type SupervisorAction = z.infer<typeof SupervisorRequest>["action"];

const parkedFile = "parked";

export async function sendSupervisorRequest(
  folder: string,
  action: SupervisorAction,
  now: Date = new Date(),
): Promise<void> {
  // The name sorts by time, so the supervisor reads the requests in order.
  const name = `${String(now.getTime()).padStart(15, "0")}-${crypto.randomUUID()}.json`;
  await writeFileAtomic(join(folder, name), `${JSON.stringify({ action, at: now.toISOString() })}\n`);
}

export interface RequestReader {
  // The requests that came since the last call, oldest first.
  readonly take: () => SupervisorAction[];
}

export function requestReader(folder: string): RequestReader {
  const seen = new Set<string>();
  return {
    take: () => {
      let names: string[];
      try {
        names = readdirSync(folder)
          .filter((name) => name.endsWith(".json"))
          .sort();
      } catch {
        return [];
      }
      const actions: SupervisorAction[] = [];
      for (const name of names) {
        if (seen.has(name)) continue;
        const path = join(folder, name);
        let text: string;
        try {
          text = readFileSync(path, "utf8");
        } catch {
          // Another program holds the file for a moment, as an antivirus does: the next look reads it.
          continue;
        }
        seen.add(name);
        try {
          const parsed = SupervisorRequest.safeParse(JSON.parse(text));
          if (parsed.success) actions.push(parsed.data.action);
        } catch {
          // A broken request is dropped.
        }
        try {
          rmSync(path, { force: true });
          seen.delete(name);
        } catch {
          // Windows can hold the file for a moment: `seen` keeps it from counting twice.
        }
      }
      return actions;
    },
  };
}

// Removes every request, such as the ones from before this supervisor started.
export function clearSupervisorRequests(folder: string): void {
  try {
    for (const name of readdirSync(folder)) {
      if (name.endsWith(".json")) rmSync(join(folder, name), { force: true });
    }
  } catch {
    // No folder yet.
  }
}

// The supervisor marks that it waits for a restart request, after a taken port or bad settings.
// Only then does `agenthub start` send one: a server that is still starting must not restart.
export function markParked(folder: string, parked: boolean): void {
  try {
    if (parked) {
      mkdirSync(folder, { recursive: true });
      writeFileSync(join(folder, parkedFile), "");
    } else rmSync(join(folder, parkedFile), { force: true });
  } catch {
    // Without the mark, `agenthub start` waits instead of waking it: slower, never wrong.
  }
}

export function isParked(folder: string): boolean {
  try {
    readFileSync(join(folder, parkedFile));
    return true;
  } catch {
    return false;
  }
}
