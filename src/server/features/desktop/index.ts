// Agent Hub as a program on the computer: its state for the tray and `agenthub status`, and the
// quit and restart requests of the command line and the tray.
import { z } from "zod";
import type { DesktopStatus } from "../../../shared/desktop.ts";
import { get, HttpError, post } from "../../http/router.ts";
import { isProcessAlive } from "../../platform/instance-lock.ts";
import { supervisedVariable } from "../../platform/supervisor.ts";
import type { ExitReason, ServerFeature, Services } from "../../services.ts";

// Long enough for the answer to leave before the server stops.
const exitDelayMs = 100;

// Quit and restart come only from this computer: a phone could stop Agent Hub, but never start it again.
function requireThisComputer(request: Request): void {
  const host = new URL(request.url).hostname;
  if (host !== "127.0.0.1" && host !== "localhost") {
    throw new HttpError(403, "Only this computer can stop or restart Agent Hub.");
  }
}

function exitRoute(services: Services, path: string, reason: ExitReason): ReturnType<typeof post> {
  return post(path, z.unknown(), ({ request }) => {
    requireThisComputer(request);
    setTimeout(() => {
      services.requestExit(reason);
    }, exitDelayMs).unref();
    return { ok: true };
  });
}

// True while the supervisor that started this server still runs: only then does a restart come back.
function supervisorAlive(services: Services): boolean {
  const pid = Number(services.env[supervisedVariable]);
  return Number.isSafeInteger(pid) && pid > 0 && isProcessAlive(pid);
}

export const feature: ServerFeature = {
  name: "desktop",
  routes: (services) => {
    const startedAt = services.now().toISOString();
    return [
      get("/api/desktop/status", ({ request }): DesktopStatus => ({
        app: "agenthub",
        version: services.build.version,
        port: Number(new URL(request.url).port || services.config.port),
        activity: services.activity.state(),
        supervised: supervisorAlive(services),
        pid: process.pid,
        startedAt,
      })),
      exitRoute(services, "/api/desktop/quit", "quit"),
      exitRoute(services, "/api/desktop/restart", "restart"),
    ];
  },
};
