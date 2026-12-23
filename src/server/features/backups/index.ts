import { isAbsolute } from "node:path";
import { z } from "zod";
import { agentsChanged } from "../../../shared/agents.ts";
import {
  AddPlaceBody,
  BackupsChange,
  RestoreBody,
  RestoreSource,
  type BackupsView,
  type FoundBackup,
  type GitHubStatus,
  type RestoreStatus,
} from "../../../shared/backups.ts";
import { chatListed, chatRemoved } from "../../../shared/chat-changes.ts";
import { readEvent } from "../../../shared/events.ts";
import {
  FolderBody,
  HomeBody,
  UseBody,
  type CloudChoices,
  type FolderAbout,
  type FolderLook,
  type UsedAgents,
} from "../../../shared/protection.ts";
import { del, get, HttpError, patch, post } from "../../http/router.ts";
import type { ServerFeature, Services } from "../../services.ts";
import { onChatsStart } from "../chats/index.ts";
import { seedDemoBackups } from "./demo.ts";
import { keepDailyCopies } from "./leave.ts";
import { fakeOf, tokensOf } from "./github/index.ts";
import { backupError } from "./errors.ts";
import { ChatArrivals } from "./arrivals.ts";
import { HomeOfAgents } from "./home.ts";
import { BackupManager } from "./manager.ts";
import { usualTimes, type BackupTimes } from "./times.ts";
import { Restorer } from "./restore.ts";
import type { Surroundings } from "./guard.ts";
import { DemoBody } from "./scenes.ts";
import { Turns } from "./turns.ts";
import { surroundingsOf } from "./surroundings.ts";

const FakeAnswer = z.object({ login: z.enum(["waiting", "approved", "refused"]) });

interface Running {
  readonly home: HomeOfAgents;
  readonly arrivals: ChatArrivals;
  readonly timer: ReturnType<typeof setInterval>;
  readonly manager: BackupManager;
  readonly restorer: Restorer;
  readonly unsubscribe: () => void;
}

const running = new WeakMap<Services, Running>();

function runningOf(services: Services): Running {
  const found = running.get(services);
  if (found === undefined) throw new Error("The backups feature has not started.");
  return found;
}

// Backups: a live copy and a daily copy of every agent, in the places that the person picks.
export function createBackupsFeature(
  times: BackupTimes = usualTimes,
  around: (services: Services) => Surroundings = surroundingsOf,
): ServerFeature {
  return {
    name: "backups",
    routes: (services) => {
      const manager = (): BackupManager => runningOf(services).manager;
      const restorer = (): Restorer => runningOf(services).restorer;
      const home = (): HomeOfAgents => runningOf(services).home;
      return [
        get("/api/backups", (): Promise<BackupsView> => manager().known()),
        get("/api/backups/about", ({ query }): Promise<FolderAbout> => {
          const path = query.get("path") ?? "";
          if (!isAbsolute(path)) throw backupError("folder-missing");
          return manager().about(path);
        }),
        patch("/api/backups", BackupsChange, ({ body }): Promise<BackupsView> => manager().change(body)),
        // Where the agents live.
        get("/api/backups/choices", (): Promise<CloudChoices> => home().choices()),
        get("/api/backups/look", ({ query }): Promise<FolderLook> => home().look(query.get("path") ?? "")),
        post("/api/backups/home", HomeBody, ({ body }): Promise<BackupsView> => home().choose(body)),
        post("/api/backups/not-online", FolderBody, ({ body }): Promise<BackupsView> =>
          home().takeBack(body.path),
        ),
        post("/api/backups/use", UseBody, ({ body }): Promise<UsedAgents> => home().use(body)),
        post("/api/backups/now", z.object({}), (): BackupsView => manager().copyNow()),
        post("/api/backups/places", AddPlaceBody, async ({ body }): Promise<BackupsView> => {
          if (body.onlyCopies === true) await home().leave(body.path);
          return manager().addPlace(body.path, body.online);
        }),
        del("/api/backups/places/:id", ({ params }): Promise<BackupsView> =>
          manager().removePlace(params.id),
        ),
        post("/api/backups/places/:id/again", z.object({}), ({ params }): BackupsView =>
          manager().startAgain(params.id),
        ),
        post("/api/backups/restore/find", RestoreSource, ({ body }): Promise<FoundBackup> =>
          restorer().find(body),
        ),
        get("/api/backups/restore", (): RestoreStatus => restorer().status),
        post("/api/backups/restore", RestoreBody, ({ body }): Promise<RestoreStatus> =>
          restorer().start(body),
        ),
        del("/api/backups/restore", (): Promise<RestoreStatus> => restorer().clear()),
        get("/api/backups/github", (): GitHubStatus => manager().github.status),
        post("/api/backups/github/connect", z.object({}), (): Promise<GitHubStatus> =>
          manager().github.connect(),
        ),
        del("/api/backups/github/connect", (): Promise<GitHubStatus> => manager().github.cancel()),
        // What the person does on the page of the GitHub in memory.
        post("/api/backups/github/fake", FakeAnswer, ({ body }): undefined => {
          const fake = fakeOf(services);
          if (fake === null) throw new HttpError(404, "Not found");
          fake.login = body.login;
        }),
        // The demo and the captures show a state that is hard to bring about.
        post("/api/backups/demo", DemoBody, ({ body }): BackupsView => {
          if (services.env["AGENTHUB_ENGINE"] !== "fake") throw new HttpError(404, "Not found");
          return manager().show(body.scene);
        }),
      ];
    },
    demo: seedDemoBackups,
    start: async (services) => {
      const turns = new Turns();
      const manager = new BackupManager(services, times, around(services));
      const restorer = new Restorer(services, manager, turns);
      await restorer.recover();
      await manager.start();
      const arrivals = new ChatArrivals(services, manager, turns);
      const home = new HomeOfAgents(services, manager, arrivals);
      const bring = (): void => void arrivals.bring().catch(() => undefined);
      const timer = setInterval(bring, times.arrivalsMs);
      const unsubscribe = services.bus.subscribe((envelope) => {
        if (envelope.type === agentsChanged.type) {
          void manager.refresh().catch(() => undefined);
          bring();
        }
        // A chat that works now is copied when it ends its turn.
        const chat = readEvent(chatListed, envelope);
        if (chat !== null && chat.state !== "working") manager.chatChanged(chat.agentId);
        if (envelope.type === chatRemoved.type) manager.chatChanged(null);
      });
      // The first copies may start before the chats do.
      onChatsStart(services, () => {
        manager.chatChanged(null);
      });
      running.set(services, { manager, restorer, unsubscribe, home, arrivals, timer });
    },
    stop: async (services) => {
      const found = running.get(services);
      running.delete(services);
      found?.unsubscribe();
      clearInterval(found?.timer);
      found?.arrivals.stop();
      await found?.restorer.stop();
      await found?.manager.stop();
    },
    forget: async (services) => {
      await tokensOf(services).remove();
      await keepDailyCopies(services);
    },
  };
}

export const feature = createBackupsFeature();
