import { expect, test } from "bun:test";
import { engineNames } from "../../../../src/shared/engine-port.ts";
import { createEngineRegistry } from "../../../../src/server/engine/registry.ts";

test("AGENTHUB_ENGINE=fake gives the fake engine for every engine name", () => {
  const registry = createEngineRegistry({ AGENTHUB_ENGINE: "fake" }, []);
  expect(registry.fake).toBe(true);
  for (const name of engineNames) expect(registry.get(name)?.name).toBe(name);
});

test("without it, only the adapters that exist are there", () => {
  const registry = createEngineRegistry({}, []);
  expect(registry.fake).toBe(false);
  expect(registry.get("claude-code")).toBeNull();
});

test("an unknown AGENTHUB_ENGINE is refused", () => {
  expect(() => createEngineRegistry({ AGENTHUB_ENGINE: "magic" }, [])).toThrow("AGENTHUB_ENGINE");
});
