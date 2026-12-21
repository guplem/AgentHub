// The settings of Agent Hub as a program, and the keep-awake helper that follows them.
import { DesktopSettings, DesktopSettingsChange, type DesktopSettingsView } from "../../../shared/desktop.ts";
import { get, patch, type Route } from "../../http/router.ts";
import type { KeepAwake, KeepAwakeStarter } from "../../platform/keep-awake.ts";
import type { Services } from "../../services.ts";
import type { JsonStore } from "../../state/store.ts";

export interface DesktopSettingsPart {
  readonly start: (services: Services) => Promise<void>;
  readonly stop: () => void;
  readonly routes: (services: Services) => Route[];
}

export function desktopSettings(
  startKeepAwake: (services: Services) => KeepAwakeStarter,
): DesktopSettingsPart {
  let helper: KeepAwake | null = null;
  let available = true;
  const store = (services: Services): JsonStore<DesktopSettings> =>
    services.store("desktop.settings", DesktopSettings, () => ({ keepAwake: false }));
  const apply = (services: Services, settings: DesktopSettings): void => {
    if (settings.keepAwake && helper === null) {
      helper = startKeepAwake(services)(process.pid);
      available = helper !== null;
    } else if (!settings.keepAwake && helper !== null) {
      helper.stop();
      helper = null;
    }
  };
  const view = (settings: DesktopSettings): DesktopSettingsView => ({
    ...settings,
    keepAwakeAvailable: available,
  });
  return {
    start: async (services) => {
      apply(services, await store(services).read());
    },
    stop: () => {
      helper?.stop();
      helper = null;
    },
    routes: (services) => [
      get("/api/desktop/settings", async () => view(await store(services).read())),
      patch("/api/desktop/settings", DesktopSettingsChange, async ({ body }) => {
        const settings = await store(services).update((current) => ({
          keepAwake: body.keepAwake ?? current.keepAwake,
        }));
        apply(services, settings);
        return view(settings);
      }),
    ],
  };
}
