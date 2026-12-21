import { z } from "zod";
import { agentsChanged } from "../../../shared/agents.ts";
import { AddPlaceBody, BackupsChange, type BackupsView } from "../../../shared/backups.ts";
import { del, get, patch, post } from "../../http/router.ts";
import type { ServerFeature, Services } from "../../services.ts";
import { seedDemoBackups } from "./demo.ts";
import { BackupManager, usualTimes, type BackupTimes } from "./manager.ts";

interface Running {
  readonly manager: BackupManager;
  readonly unsubscribe: () => void;
}

const running = new WeakMap<Services, Running>();

function managerOf(services: Services): BackupManager {
  const found = running.get(services);
  if (found === undefined) throw new Error("The backups feature has not started.");
  return found.manager;
}

// Backups: a live copy and a daily copy of every agent, in the places that the person picks.
export function createBackupsFeature(times: BackupTimes = usualTimes): ServerFeature {
  return {
    name: "backups",
    routes: (services) => {
      const manager = (): BackupManager => managerOf(services);
      return [
        get("/api/backups", (): BackupsView => manager().view()),
        patch("/api/backups", BackupsChange, ({ body }): Promise<BackupsView> => manager().change(body)),
        post("/api/backups/now", z.object({}), (): BackupsView => manager().copyNow()),
        post("/api/backups/places", AddPlaceBody, ({ body }): Promise<BackupsView> =>
          manager().addPlace(body.path),
        ),
        del("/api/backups/places/:id", ({ params }): Promise<BackupsView> =>
          manager().removePlace(params.id),
        ),
        post("/api/backups/places/:id/again", z.object({}), ({ params }): BackupsView =>
          manager().startAgain(params.id),
        ),
      ];
    },
    demo: seedDemoBackups,
    start: async (services) => {
      const manager = new BackupManager(services, times);
      await manager.start();
      const unsubscribe = services.bus.subscribe((envelope) => {
        if (envelope.type === agentsChanged.type) void manager.refresh().catch(() => undefined);
      });
      running.set(services, { manager, unsubscribe });
    },
    stop: async (services) => {
      const found = running.get(services);
      running.delete(services);
      found?.unsubscribe();
      await found?.manager.stop();
    },
  };
}

export const feature = createBackupsFeature();
