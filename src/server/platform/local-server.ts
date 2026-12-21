// Talks to the Agent Hub that runs on this computer, through its local address. The command line
// and the supervisor use it; the Host guard lets 127.0.0.1 through.
import { DesktopStatus } from "../../shared/desktop.ts";

const answerTimeoutMs = 3_000;

export function localUrl(port: number): string {
  return `http://127.0.0.1:${String(port)}`;
}

// The status of the Agent Hub on this port, or null when nothing answers as Agent Hub.
export async function readLocalStatus(
  port: number,
  timeoutMs = answerTimeoutMs,
): Promise<DesktopStatus | null> {
  try {
    const response = await fetch(`${localUrl(port)}/api/desktop/status`, {
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) return null;
    const parsed = DesktopStatus.safeParse(await response.json());
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

// Asks the Agent Hub on this port to quit or restart. False when it did not take the request.
export async function requestLocal(port: number, action: "quit" | "restart"): Promise<boolean> {
  try {
    const response = await fetch(`${localUrl(port)}/api/desktop/${action}`, {
      method: "POST",
      signal: AbortSignal.timeout(answerTimeoutMs),
    });
    return response.ok;
  } catch {
    return false;
  }
}
