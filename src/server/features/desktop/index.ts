// Agent Hub as a program on the computer: its state for the tray and `agenthub status`, and the
// quit and restart requests of the command line and the tray.
import { z } from "zod";
import type { DesktopStatus } from "../../../shared/desktop.ts";
import { get, HttpError, post } from "../../http/router.ts";
import { autostartControl, type Autostart } from "../../platform/autostart-control.ts";
import { isProcessAlive } from "../../platform/instance-lock.ts";
import { supervisedVariable } from "../../platform/supervisor.ts";
import { systemKeepAwake, type KeepAwakeStarter } from "../../platform/keep-awake.ts";
import { realSystem } from "../../platform/system.ts";
import type { ExitReason, ServerFeature, Services } from "../../services.ts";
import { desktopSettings } from "./settings.ts";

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

// A helper that does nothing and never ends.
const demoKeepAwake: KeepAwakeStarter = {
  available: true,
  start: () => ({ stop: () => undefined, ended: new Promise<void>(() => undefined) }),
};

// The demo's start at sign-in, which changes nothing on the computer.
function demoAutostart(): Autostart {
  let on = true;
  return {
    isOn: () => Promise.resolve(on),
    turnOn: () => {
      on = true;
      return Promise.resolve({ saved: true, lingers: true });
    },
    turnOff: () => {
      on = false;
      return Promise.resolve(true);
    },
  };
}

// The arguments are seams for the tests: the real ones start programs.
export function createDesktopFeature(
  startKeepAwake: (services: Services) => KeepAwakeStarter = (services) => systemKeepAwake(services.env),
  realAutostart: (services: Services) => Autostart = (services) =>
    autostartControl(realSystem(), services.env),
): ServerFeature {
  // The demo keeps nothing awake: it is a test of the screens, not of the computer.
  const demos = new WeakMap<Services, Autostart>();
  const settings = desktopSettings(
    (services) => (demos.has(services) ? demoKeepAwake : startKeepAwake(services)),
    (services) => demos.get(services) ?? realAutostart(services),
  );
  return {
    name: "desktop",
    shared: true,
    demo: (services) => {
      demos.set(services, demoAutostart());
    },
    start: settings.start,
    stop: settings.stop,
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
        ...settings.routes(services),
      ];
    },
  };
}

export const feature: ServerFeature = createDesktopFeature();
