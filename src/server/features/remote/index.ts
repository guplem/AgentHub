import { devicesChanged, pairingRequested, pairingSettled } from "../../../shared/remote.ts";
import type { Services, ServerFeature } from "../../services.ts";
import { DevicePairing, hashOf, StoredDevices } from "./pairing.ts";
import { pairingRoutes, trustCheck } from "./routes.ts";

// Use from the phone and other devices: device pairing and the access check of every `/api`
// request. The computer itself needs no pairing.
const pairings = new WeakMap<Services, DevicePairing>();

function pairingOf(services: Services): DevicePairing {
  const pairing = pairings.get(services);
  if (pairing === undefined) throw new Error("The remote feature has not started.");
  return pairing;
}

const undos = new WeakMap<Services, () => void>();

export const feature: ServerFeature = {
  name: "remote",
  routes: (services) => pairingRoutes(() => pairingOf(services)),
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
    pairings.set(services, pairing);
    undos.set(services, services.checkAccess(trustCheck(pairing)));
  },
  stop: (services) => {
    undos.get(services)?.();
    undos.delete(services);
    pairings.delete(services);
  },
};
