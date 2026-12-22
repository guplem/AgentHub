// Which chats of other computers came to each agent, so each one comes once.
import { z } from "zod";
import type { Services } from "../../services.ts";
import type { JsonStore } from "../../state/store.ts";

// By agent id, and then by "<id in the record>/<chat id>": the id that the chat has here.
const Arrived = z.record(z.string(), z.record(z.string(), z.string()));
export type Arrived = z.infer<typeof Arrived>;

const stores = new WeakMap<Services, JsonStore<Arrived>>();

export function arrivedStore(services: Services): JsonStore<Arrived> {
  let store = stores.get(services);
  if (store === undefined) {
    store = services.store("backups.arrived", Arrived, (): Arrived => ({}));
    stores.set(services, store);
  }
  return store;
}

// The names that the chats of `shown` had on the other computers.
export async function earlierIds(
  services: Services,
  agentId: string,
  shown: ReadonlySet<string>,
): Promise<string[]> {
  const came = (await arrivedStore(services).read())[agentId] ?? {};
  return Object.entries(came).flatMap(([key, id]) =>
    shown.has(id) ? [key.slice(key.indexOf("/") + 1)] : [],
  );
}
