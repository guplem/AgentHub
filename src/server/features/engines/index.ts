import { z } from "zod";
import type { EngineName } from "../../../shared/engine-port.ts";
import {
  DefaultEngine,
  defaultEngineChanged,
  EngineName as EngineNameSchema,
  LoginInput,
  type EngineList,
} from "../../../shared/engine-setup.ts";
import { del, get, HttpError, post, put } from "../../http/router.ts";
import type { ServerFeature, Services } from "../../services.ts";
import type { JsonStore } from "../../state/store.ts";
import { createApprovalGate, Remembered, type ApprovalGate } from "./approvals.ts";
import { createSetupService, type SetupService } from "./setup.ts";

export type { ApprovalGate } from "./approvals.ts";

// The engines: their setup (detect, install, login, validate) and the default engine. Every profile uses
// the same ones, so each helper here works with `services.main`.

const Settings = z.object({ default: EngineNameSchema.nullable() });
type Settings = z.infer<typeof Settings>;

const FakeReset = z.object({
  installed: z.boolean(),
  loggedIn: z.boolean(),
  installFails: z.boolean().optional(),
  installWaits: z.boolean().optional(),
});

// One setup service per running app.
const running = new WeakMap<Services, SetupService>();

function setupOf({ main: services }: Services): SetupService {
  let service = running.get(services);
  if (service === undefined) {
    service = createSetupService({
      engines: services.engines,
      bus: services.bus,
      activity: services.activity,
      validate: { environment: environmentOf(services) },
    });
    running.set(services, service);
  }
  return service;
}

function environmentOf(services: Services): Record<string, string> {
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(services.env)) if (value !== undefined) result[key] = value;
  return result;
}

function nameOf(raw: string): EngineName {
  const parsed = EngineNameSchema.safeParse(raw);
  if (!parsed.success) throw new HttpError(404, "There is no such engine.");
  return parsed.data;
}

// One gate per running app. The chat code answers an engine's `requestApproval` with it.
const gates = new WeakMap<Services, ApprovalGate>();

export function approvalGate({ main: services }: Services): ApprovalGate {
  let gate = gates.get(services);
  if (gate === undefined) {
    gate = createApprovalGate(services.store("engines.permissions", Remembered, () => ({})));
    gates.set(services, gate);
  }
  return gate;
}

// The gate of the chats with no agent. Their id is the same in every profile, so what one person
// allowed there stays in the store of their own profile.
const ownGates = new WeakMap<Services, ApprovalGate>();

export function ownApprovalGate(services: Services): ApprovalGate {
  let gate = ownGates.get(services);
  if (gate === undefined) {
    gate = createApprovalGate(services.store("chats.permissions", Remembered, () => ({})));
    ownGates.set(services, gate);
  }
  return gate;
}

const settingsOf = ({ main }: Services): JsonStore<Settings> =>
  main.store<Settings>("engines", Settings, () => ({ default: null }));

// The engine for an agent with no choice of its own. Null until the person picks one.
export async function defaultEngine(services: Services): Promise<EngineName | null> {
  return (await settingsOf(services).read()).default;
}

// Asks the programs again, so the pages show a login that a chat found ended. Never throws.
export async function recheckEngines(services: Services): Promise<void> {
  await setupOf(services)
    .recheck()
    .catch(() => undefined);
}

export const feature: ServerFeature = {
  name: "engines",
  shared: true,
  routes: (services) => {
    const setup = setupOf(services);
    const settings = settingsOf(services);
    const gate = approvalGate(services);
    return [
      // The kinds of action that an agent does without asking, after "Do not ask again".
      get("/api/engines/permissions/:agentId", async ({ params }) => ({
        kinds: await gate.remembered(params.agentId),
      })),
      del("/api/engines/permissions/:agentId", async ({ params }) => {
        await gate.forget(params.agentId);
      }),
      get("/api/engines", async (): Promise<EngineList> => {
        const [engines, current] = await Promise.all([setup.list(), settings.read()]);
        return { engines, default: current.default };
      }),
      put("/api/engines/default", DefaultEngine, async ({ body }): Promise<DefaultEngine> => {
        if (body.engine !== null && services.engines.get(body.engine) === null) {
          throw new HttpError(409, "Agent Hub cannot use this engine yet.");
        }
        await settings.update((current) => ({ ...current, default: body.engine }));
        services.bus.publish(defaultEngineChanged, body);
        return body;
      }),
      get("/api/engines/:name", ({ params }) => setup.info(nameOf(params.name))),
      post("/api/engines/:name/install", z.unknown(), ({ params }) => setup.install(nameOf(params.name))),
      post("/api/engines/:name/login", z.unknown(), ({ params }) => setup.startLogin(nameOf(params.name))),
      post("/api/engines/:name/login/advance", LoginInput, ({ params, body }) =>
        setup.advanceLogin(nameOf(params.name), body),
      ),
      del("/api/engines/:name/login", ({ params }) => {
        setup.cancelLogin(nameOf(params.name));
      }),
      post("/api/engines/:name/logout", z.unknown(), ({ params }) => setup.logout(nameOf(params.name))),
      post("/api/engines/:name/validate", z.unknown(), ({ params }) => setup.validate(nameOf(params.name))),
      // Only with the fake engine: sets an engine's scripted setup, such as "not installed".
      post("/api/engines/:name/fake-reset", FakeReset, async ({ params, body }) => {
        const name = nameOf(params.name);
        if (!services.engines.resetFake(name, body)) throw new HttpError(404, "Only the demo can do this.");
        return setup.forget(name);
      }),
    ];
  },
  stop: (services) => {
    running.get(services)?.stop();
    running.delete(services);
  },
};
