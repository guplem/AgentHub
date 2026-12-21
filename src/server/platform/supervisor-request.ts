// How the command line reaches the supervisor, which has no window and, on Windows, no signal
// that another process could send: a small file in the state folder that it reads each second.
// "stop" ends the supervisor and the server, also during the wait after a crash. "restart"
// starts the server again, also after a taken port.
import { readFileSync, rmSync } from "node:fs";
import { z } from "zod";
import { writeFileAtomic } from "../state/files.ts";

const SupervisorRequest = z.object({ action: z.enum(["stop", "restart"]), at: z.string() });
export type SupervisorAction = z.infer<typeof SupervisorRequest>["action"];

export async function sendSupervisorRequest(
  file: string,
  action: SupervisorAction,
  now: Date = new Date(),
): Promise<void> {
  await writeFileAtomic(file, `${JSON.stringify({ action, at: now.toISOString() })}\n`);
}

// Reads and removes the request, or null when none waits.
export function takeSupervisorRequest(file: string): SupervisorAction | null {
  let text: string;
  try {
    text = readFileSync(file, "utf8");
  } catch {
    return null;
  }
  try {
    rmSync(file, { force: true });
  } catch {
    // Windows can hold the file for a moment: the request then counts once more, which is harmless.
  }
  try {
    const parsed = SupervisorRequest.safeParse(JSON.parse(text));
    return parsed.success ? parsed.data.action : null;
  } catch {
    return null;
  }
}

export function clearSupervisorRequest(file: string): void {
  try {
    rmSync(file, { force: true });
  } catch {
    // Nothing to clear.
  }
}
