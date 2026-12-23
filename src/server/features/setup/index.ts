import { z } from "zod";
import {
  changeSetup,
  freshSetup,
  setupForProfile,
  SetupChange,
  setupChanged,
  SetupState,
} from "../../../shared/setup.ts";
import { get, HttpError, post } from "../../http/router.ts";
import type { ServerFeature, Services } from "../../services.ts";
import type { JsonStore } from "../../state/store.ts";
import { agentsOf } from "../agents/index.ts";
import { defaultEngine } from "../engines/index.ts";

// The progress of the first-run setup (`src/shared/setup.ts`). Null until the person does the first step.
const storeOf = (services: Services): JsonStore<SetupState | null> =>
  services.store("setup", SetupState.nullable(), () => null);

// With no progress kept, a copy that already has an agent and an AI needs no setup.
async function start(services: Services): Promise<SetupState> {
  const used = (await defaultEngine(services)) !== null && (await agentsOf(services).list()).length > 0;
  if (services.main !== services) return setupForProfile((await defaultEngine(services)) !== null, used);
  return { ...freshSetup, finished: used };
}

export const feature: ServerFeature = {
  name: "setup",
  // The demo has been set up. Its specs and captures start again with `fake-reset`.
  demo: (services) => storeOf(services).write({ ...freshSetup, finished: true }),
  routes: (services) => {
    const store = storeOf(services);
    const read = async (): Promise<SetupState> => (await store.read()) ?? (await start(services));
    const save = async (change: (state: SetupState) => SetupState): Promise<SetupState> => {
      const first = await start(services);
      const state =
        (await store.update((current) => {
          const before = current ?? first;
          return { ...change(before), revision: before.revision + 1 };
        })) ?? first;
      services.bus.publish(setupChanged, state);
      return state;
    };
    return [
      get("/api/setup", read),
      post("/api/setup", SetupChange, ({ body }) => save((state) => changeSetup(state, body))),
      // Only with the fake engine: starts the setup from the beginning.
      post("/api/setup/fake-reset", z.object({ finished: z.boolean() }), ({ body }) => {
        if (!services.engines.fake) throw new HttpError(404, "Only the demo can do this.");
        return save(() => ({ ...freshSetup, finished: body.finished }));
      }),
    ];
  },
};
