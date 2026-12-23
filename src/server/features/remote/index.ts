import { existsSync } from "node:fs";
import {
  type PushMessage,
  devicesChanged,
  pairingRequested,
  pairingSettled,
  remoteStatusChanged,
} from "../../../shared/remote.ts";
import { runCommand } from "../../platform/command.ts";
import type { Services, ServerFeature } from "../../services.ts";
import type { JsonStore } from "../../state/store.ts";
import { StoredAccess } from "./access.ts";
import { DevicePairing, hashOf, StoredDevices } from "./pairing.ts";
import { WebPush, StoredPush } from "./push.ts";
import { pushRoutes } from "./push-routes.ts";
import { pairingRoutes, trustCheck } from "./routes.ts";
import { statusRoutes } from "./status-routes.ts";
import { fakeTailscale, type FakeTailscale } from "./tailscale-fake.ts";
import { findTailscale, oneAtATime, realTailscale, type TailscaleClient } from "./tailscale.ts";
import { RemoteWatcher } from "./watcher.ts";

// Use from the phone and other devices: Tailscale access, device pairing, and the access check
// of every `/api` request. The computer itself needs no pairing.
interface Running {
  readonly pairing: DevicePairing;
  readonly push: WebPush;
  readonly watcher: RemoteWatcher;
  readonly fake: FakeTailscale | null;
  readonly undo: () => void;
}

const running = new WeakMap<Services, Running>();
const accessStore = (services: Services): JsonStore<StoredAccess> =>
  services.store("remote.access", StoredAccess, () => ({ wasReady: false, port: null }));
const watchEveryMs = 30_000;

function runningOf(services: Services): Running {
  const found = running.get(services);
  if (found === undefined) throw new Error("The remote feature has not started.");
  return found;
}

interface Tailscale {
  readonly client: TailscaleClient;
  readonly fake: FakeTailscale | null;
}

// The computer has one Tailscale, so every profile uses this one client.
const shared = new WeakMap<Services, Tailscale>();

function tailscaleFor({ main }: Services): Tailscale {
  let found = shared.get(main);
  if (found === undefined) {
    found = openTailscale(main);
    shared.set(main, found);
  }
  return found;
}

// `AGENTHUB_TAILSCALE=fake` picks the scripted Tailscale of the demo and the tests.
function openTailscale(services: Services): Tailscale {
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
  return { client: oneAtATime(realTailscale(runCommand, program)), fake: null };
}

// The name of the profile, once more than one person shares this Agent Hub.
async function sharedName(services: Services): Promise<string | null> {
  const all = await services.profiles.list();
  return all.length < 2 ? null : (all.find(({ id }) => id === services.profile.id)?.name ?? null);
}

export const feature: ServerFeature = {
  name: "remote",
  routes: (services) => [
    ...pairingRoutes(() => runningOf(services).pairing, {
      id: services.profile.id,
      name: () => sharedName(services),
    }),
    ...statusRoutes(() => runningOf(services)),
    ...pushRoutes(() => runningOf(services).push, services.profile.id),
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
    const push = new WebPush(
      services.store("remote.push", StoredPush, () => ({ privateKey: null, subscriptions: [] })),
      services.now,
    );
    let listDevices = (): Set<string> => new Set<string>();
    const pairing = await DevicePairing.open({
      store: services.store("remote.devices", StoredDevices, () => ({ devices: [] })),
      now: services.now,
      onRequest: (request) => services.bus.publish(pairingRequested, request),
      onSettled: (id, answer) => services.bus.publish(pairingSettled, { id, answer }),
      onDevicesChanged: (count) => {
        services.bus.publish(devicesChanged, { count });
        // A removed device gets no more notifications.
        void push.keepDevices(listDevices());
      },
    });
    listDevices = () => new Set(pairing.list(null).map((device) => device.id));
    const tailscale = tailscaleFor(services);
    const access = accessStore(services);
    const watcher = new RemoteWatcher({
      client: tailscale.client,
      port: services.config.port,
      allowHost: services.allowHost,
      onChange: (status) => services.bus.publish(remoteStatusChanged, status),
      memory: {
        ...(await access.read()),
        save: (memory) => void access.write(memory).catch(() => undefined),
      },
    });
    watcher.watch(watchEveryMs);
    running.set(services, {
      pairing,
      push,
      watcher,
      fake: tailscale.fake,
      undo: services.checkAccess(trustCheck(pairing, services.profile.id)),
    });
  },
  stop: (services) => {
    const found = running.get(services);
    found?.watcher.stop();
    found?.undo();
    running.delete(services);
  },
  // The address of a removed profile would lead to whatever program uses its port next.
  forget: async (services) => {
    const { port } = await accessStore(services).read();
    if (port !== null) await tailscaleFor(services).client.unserve(port);
  },
};

// Shows a notification on every device that turned them on, such as when a chat finishes while
// the person is away. Each device reads `message.texts` in its own language; a tap opens
// `message.url`. Never throws.
export function notify(services: Services, message: PushMessage): Promise<void> {
  return running.get(services)?.push.notify(message) ?? Promise.resolve();
}

export { stopSharing } from "./access.ts";
export { isLocalRequest, readCookie } from "./trust.ts";
