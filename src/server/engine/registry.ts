import type { Env } from "../config.ts";
import { engineNames, type EngineName, type EnginePort } from "../../shared/engine-port.ts";
import { createFakeEngine } from "./fake.ts";
import type { FakeSetupState } from "./fake-setup.ts";

// A real adapter. Each one lives in `src/server/engine/<name>/index.ts` and is listed in
// `src/server/engine/adapters.ts`.
export interface EngineAdapter {
  readonly name: EngineName;
  readonly create: (env: Env) => EnginePort;
}

export interface EngineRegistry {
  // True when AGENTHUB_ENGINE=fake: every engine name gives the fake engine.
  readonly fake: boolean;
  readonly get: (name: EngineName) => EnginePort | null;
  // Sets the scripted setup state of a fake engine, for the demo and the captures. False when the
  // engines are real.
  readonly resetFake: (name: EngineName, state: FakeSetupState) => boolean;
}

export function createEngineRegistry(env: Env, adapters: readonly EngineAdapter[]): EngineRegistry {
  const choice = env["AGENTHUB_ENGINE"];
  if (choice !== undefined && choice !== "" && choice !== "fake") {
    throw new Error(`AGENTHUB_ENGINE may only be "fake", not "${choice}".`);
  }
  if (choice === "fake") {
    const delayMs = Number(env["AGENTHUB_FAKE_DELAY_MS"] ?? 0) || 0;
    const engines = new Map(engineNames.map((name) => [name, createFakeEngine({ name, delayMs })]));
    return {
      fake: true,
      get: (name) => engines.get(name) ?? null,
      resetFake: (name, state) => {
        engines.get(name)?.setup.reset(state);
        return true;
      },
    };
  }
  const engines = new Map(adapters.map((adapter) => [adapter.name, adapter.create(env)]));
  return { fake: false, get: (name) => engines.get(name) ?? null, resetFake: () => false };
}
