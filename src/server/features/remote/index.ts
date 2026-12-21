import { existsSync } from "node:fs";
import {
  devicesChanged,
  pairingRequested,
  pairingSettled,
  remoteStatusChanged,
} from "../../../shared/remote.ts";
import { runCommand } from "../../platform/command.ts";
import type { Services, ServerFeature } from "../../services.ts";
import { DevicePairing, hashOf, StoredDevices } from "./pairing.ts";
import { pairingRoutes, trustCheck } from "./routes.ts";
import { statusRoutes } from "./status-routes.ts";
import { fakeTailscale, type FakeTailscale } from "./tailscale-fake.ts";
import { findTailscale, realTailscale, type TailscaleClient } from "./tailscale.ts";
import { RemoteWatcher } from "./watcher.ts";

// Use from the phone and other devices: Tailscale access, device pairing, and the access check
// of every `/api` request. The computer itself needs no pairing.
interface Running {
  readonly pairing: DevicePairing;
  readonly watcher: RemoteWatcher;
  readonly fake: FakeTailscale | null;
  readonly undo: () => void;
}

const running = new WeakMap<Services, Running>();
const watchEveryMs = 30_000;

function runningOf(services: Services): Running {
  const found = running.get(services);
  if (found === undefined) throw new Error("The remote feature has not started.");
  return found;
}

// `AGENTHUB_TAILSCALE=fake` picks the scripted Tailscale of the demo and the tests.
function tailscaleFor(services: Services): { client: TailscaleClient; fake: FakeTailscale | null } {
  if (services.env["AGENTHUB_TAILSCALE"] === "fake") {
    const fake = fakeTailscale();
    return { client: fake, fake };
  }
  const program = (): string =>
    findTailscale({
      platform: process.platform,
      env: services.env,
      exists: existsSync,
      which: (name) => Bun.which(name),
    });
  return { client: realTailscale(runCommand, program), fake: null };
}

export const feature: ServerFeature = {
  name: "remote",
  routes: (services) => [
    ...pairingRoutes(() => runningOf(services).pairing),
    ...statusRoutes(() => runningOf(services)),
  ],
  // Two example phones, whose tokens nobody knows.
  demo: async (services) => {
    const at = (days: number): string => new Date(services.now().getTime() - days * 86_400_000).toISOString();
    await services
      .store("remote.devices", StoredDevices, () => ({ devices: [] }))
      .write({
        devices: [
          { hash: hashOf(crypto.randomUUID()), label: "iPhone, Safari", createdAt: at(12) },
          { hash: hashOf(crypto.randomUUID()), label: "Android, Chrome", createdAt: at(3) },
        ],
      });
  },
  start: async (services) => {
    const pairing = await DevicePairing.open({
      store: services.store("remote.devices", StoredDevices, () => ({ devices: [] })),
      now: services.now,
      onRequest: (request) => services.bus.publish(pairingRequested, request),
      onSettled: (id, answer) => services.bus.publish(pairingSettled, { id, answer }),
      onDevicesChanged: (count) => services.bus.publish(devicesChanged, { count }),
    });
    const tailscale = tailscaleFor(services);
    const watcher = new RemoteWatcher({
      client: tailscale.client,
      port: services.config.port,
      allowHost: services.allowHost,
      onChange: (status) => services.bus.publish(remoteStatusChanged, status),
    });
    watcher.watch(watchEveryMs);
    running.set(services, {
      pairing,
      watcher,
      fake: tailscale.fake,
      undo: services.checkAccess(trustCheck(pairing)),
    });
  },
  stop: (services) => {
    const found = running.get(services);
    found?.watcher.stop();
    found?.undo();
    running.delete(services);
  },
};
