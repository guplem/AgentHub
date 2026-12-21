// Agent Hub as a program on the computer: its state for the tray and `agenthub status`, and the
// quit and restart requests of the command line and the tray.
import { z } from "zod";
import type { DesktopStatus } from "../../../shared/desktop.ts";
import { get, post } from "../../http/router.ts";
import type { ServerFeature, Services } from "../../services.ts";

// Long enough for the answer to leave before the server stops.
const exitDelayMs = 100;

function exitSoon(services: Services, reason: "quit" | "restart"): void {
  setTimeout(() => {
    services.requestExit(reason);
  }, exitDelayMs);
}

export const feature: ServerFeature = {
  name: "desktop",
  routes: (services) => [
    get("/api/desktop/status", (context): DesktopStatus => ({
      app: "agenthub",
      version: services.build.version,
      port: Number(new URL(context.request.url).port || services.config.port),
      activity: services.activity.state(),
    })),
    post("/api/desktop/quit", z.unknown(), () => {
      exitSoon(services, "quit");
      return { ok: true };
    }),
    post("/api/desktop/restart", z.unknown(), () => {
      exitSoon(services, "restart");
      return { ok: true };
    }),
  ],
};
