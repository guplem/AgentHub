// Automatic updates of the Agent Hub program, with the settings page's "Update now" and switch.
import { HttpError, get, patch, post } from "../../http/router.ts";
import { isProcessAlive } from "../../platform/instance-lock.ts";
import { releaseSource, type ReleaseSource } from "../../platform/release-source.ts";
import {
  checkRelease,
  installRelease,
  isUpdate,
  newestFor,
  type ReleaseCheck,
  type VersionProbe,
} from "../../platform/self-update.ts";
import { isSupervised } from "../../platform/supervisor.ts";
import type { ServerFeature, Services } from "../../services.ts";
import type { JsonStore } from "../../state/store.ts";
import { UpdatesCheck, UpdatesSettings, UpdatesSettingsChange } from "../../../shared/updates.ts";
import { z } from "zod";
import { Updater, type UpdateChannel } from "./updater.ts";

const tickMs = 60_000;

export interface UpdatesOptions {
  // The file that an update replaces: the running program by default.
  readonly executablePath?: string;
  readonly probe?: VersionProbe;
  readonly tickMs?: number;
}

interface Running {
  readonly updater: Updater;
  readonly timer: ReturnType<typeof setInterval>;
}

// A change comes only from this computer, as for the other settings of the program.
function requireThisComputer(request: Request): void {
  const host = new URL(request.url).hostname;
  if (host !== "127.0.0.1" && host !== "localhost") {
    throw new HttpError(403, "Change this on the computer where Agent Hub runs.");
  }
}

function channel(source: ReleaseSource, services: Services, options: UpdatesOptions): UpdateChannel {
  let last: ReleaseCheck | null = null;
  return {
    check: async () => {
      last = await checkRelease(source);
      const current = services.build.version;
      return { version: newestFor(last, current), newer: isUpdate(last, current) };
    },
    install: async () => {
      if (last === null) throw new Error("No release was checked yet.");
      await installRelease(
        source,
        last,
        {
          executablePath: options.executablePath ?? process.execPath,
          platform: process.platform,
          arch: process.arch,
        },
        ...(options.probe === undefined ? [] : [options.probe]),
      );
    },
  };
}

function demoChannel(version: string): UpdateChannel {
  return { check: () => Promise.resolve({ version, newer: false }), install: () => Promise.resolve() };
}

export function createUpdatesFeature(options: UpdatesOptions = {}): ServerFeature {
  const running = new WeakMap<Services, Running>();
  // The demo shows the updates as an installed copy sees them, with nothing to install.
  const demos = new WeakSet<Services>();
  const settings = (services: Services): JsonStore<UpdatesSettings> =>
    services.store("updates.settings", UpdatesSettings, () => UpdatesSettings.parse({}));
  const updaterOf = (services: Services): Updater => {
    const found = running.get(services);
    if (found === undefined) throw new Error("The updates feature has not started.");
    return found.updater;
  };
  return {
    name: "updates",
    shared: true,
    demo: (services) => {
      demos.add(services);
    },
    start: (services) => {
      const source = releaseSource(services.env);
      const version = services.build.version;
      const demo = demos.has(services);
      const updater = new Updater({
        current: version,
        // A copy run from the source has nothing to replace; an Agent Hub with no key trusts nothing.
        unavailable: demo
          ? null
          : version.endsWith("-dev")
            ? "development"
            : source.publicKey === null
              ? "no_key"
              : null,
        channel: demo ? demoChannel(version) : channel(source, services, options),
        auto: async () => (await settings(services).read()).auto,
        isIdle: () => services.activity.isIdle(),
        supervised: () => isSupervised(services.env, isProcessAlive),
        restart: () => {
          services.requestExit("restart");
        },
        now: services.now,
        // Under the supervisor, the output goes to logs/agenthub.log.
        log: (message) => {
          process.stderr.write(`${message}\n`);
        },
      });
      const timer = setInterval(() => {
        void updater.tick();
      }, options.tickMs ?? tickMs);
      timer.unref();
      running.set(services, { updater, timer });
    },
    stop: (services) => {
      const found = running.get(services);
      if (found !== undefined) clearInterval(found.timer);
      running.delete(services);
    },
    routes: (services) => [
      get("/api/updates/status", () => updaterOf(services).status()),
      post("/api/updates/now", z.unknown(), ({ request }) => {
        requireThisComputer(request);
        return updaterOf(services).startUpdateNow();
      }),
      post("/api/updates/check", UpdatesCheck, ({ body, request }) => {
        requireThisComputer(request);
        return updaterOf(services).startCheckNow(body.install);
      }),
      patch("/api/updates/settings", UpdatesSettingsChange, async ({ body, request }) => {
        requireThisComputer(request);
        await settings(services).update((current) => ({
          ...current,
          ...(body.auto === undefined ? {} : { auto: body.auto }),
        }));
        return updaterOf(services).status();
      }),
    ],
  };
}

export const feature: ServerFeature = createUpdatesFeature();
