// The settings of Agent Hub as a program, and the keep-awake helper that follows them.
import { DesktopSettings, DesktopSettingsChange, type DesktopSettingsView } from "../../../shared/desktop.ts";
import { get, HttpError, patch, type Route } from "../../http/router.ts";
import type { Autostart } from "../../platform/autostart-control.ts";
import type { KeepAwake, KeepAwakeStarter } from "../../platform/keep-awake.ts";
import type { Services } from "../../services.ts";
import type { JsonStore } from "../../state/store.ts";

export interface DesktopSettingsPart {
  readonly start: (services: Services) => Promise<void>;
  readonly stop: (services: Services) => void;
  readonly routes: (services: Services) => Route[];
}

// The helper of one running app. Each app keeps its own, also when tests run several.
interface Running {
  readonly starter: KeepAwakeStarter;
  helper: KeepAwake | null;
  // False once the helper ended by itself while it was wanted.
  works: boolean;
}

// A change of these settings comes only from this computer: a phone that turns keep-awake off
// could never reach the sleeping computer again to turn it back on.
function requireThisComputer(request: Request): void {
  const host = new URL(request.url).hostname;
  if (host !== "127.0.0.1" && host !== "localhost") {
    throw new HttpError(403, "Change this on the computer where Agent Hub runs.");
  }
}

export function desktopSettings(
  starterOf: (services: Services) => KeepAwakeStarter,
  autostartOf: (services: Services) => Autostart,
): DesktopSettingsPart {
  const running = new WeakMap<Services, Running>();
  const store = (services: Services): JsonStore<DesktopSettings> =>
    services.store("desktop.settings", DesktopSettings, () => DesktopSettings.parse({}));
  const state = (services: Services): Running => {
    let found = running.get(services);
    if (found === undefined) {
      found = { starter: starterOf(services), helper: null, works: true };
      running.set(services, found);
    }
    return found;
  };
  const apply = (services: Services, settings: DesktopSettings): void => {
    const now = state(services);
    if (settings.keepAwake && now.helper === null) {
      const helper = now.starter.start(process.pid);
      now.helper = helper;
      now.works = helper !== null;
      void helper?.ended.then(() => {
        // Ended by itself while it was wanted: say so, and let the person switch it again.
        if (now.helper !== helper) return;
        now.helper = null;
        now.works = false;
      });
    } else if (!settings.keepAwake && now.helper !== null) {
      const helper = now.helper;
      now.helper = null;
      helper.stop();
    }
  };
  const view = async (services: Services, settings: DesktopSettings): Promise<DesktopSettingsView> => {
    const now = state(services);
    return {
      ...settings,
      keepAwakeAvailable: now.starter.available && now.works,
      startsWithComputer: await autostartOf(services).isOn(),
    };
  };
  return {
    start: async (services) => {
      apply(services, await store(services).read());
    },
    stop: (services) => {
      const now = running.get(services);
      const helper = now?.helper ?? null;
      if (now !== undefined) now.helper = null;
      helper?.stop();
    },
    routes: (services) => [
      get("/api/desktop/settings", async () => view(services, await store(services).read())),
      patch("/api/desktop/settings", DesktopSettingsChange, async ({ body, request }) => {
        requireThisComputer(request);
        if (body.startsWithComputer !== undefined) {
          const autostart = autostartOf(services);
          const done = body.startsWithComputer ? (await autostart.turnOn()).saved : await autostart.turnOff();
          if (!done) throw new HttpError(500, "The computer refused this change.");
        }
        // A switch turned again gives a helper that stopped by itself one more try.
        if (body.keepAwake === true) state(services).works = true;
        const settings = await store(services).update((current) => ({
          ...current,
          ...(body.keepAwake === undefined ? {} : { keepAwake: body.keepAwake }),
        }));
        apply(services, settings);
        return view(services, settings);
      }),
    ],
  };
}
