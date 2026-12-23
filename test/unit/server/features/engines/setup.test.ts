import { expect, test } from "bun:test";
import { createEngineRegistry, type EngineRegistry } from "../../../../../src/server/engine/registry.ts";
import { createActivity } from "../../../../../src/server/platform/activity.ts";
import { createSetupService, type SetupService } from "../../../../../src/server/features/engines/setup.ts";
import { createEventBus } from "../../../../../src/server/http/bus.ts";
import { engineChanged } from "../../../../../src/shared/engine-setup.ts";
import { readEvent } from "../../../../../src/shared/events.ts";

function service(options: { loginMs?: number } = {}): { engines: EngineRegistry; setup: SetupService } {
  const engines = createEngineRegistry({ AGENTHUB_ENGINE: "fake" }, []);
  return { engines, setup: createSetupService({ engines, bus: createEventBus(), ...options }) };
}

test("a login that nobody finishes ends as expired, and stays ended", async () => {
  const { engines, setup } = service({ loginMs: 5 });
  engines.resetFake("claude-code", { installed: true, loggedIn: false });
  setup.startLogin("claude-code");
  await Bun.sleep(20);
  expect((await setup.info("claude-code")).login).toMatchObject({ step: "failed", problem: "expired" });
  const refused = await setup.advanceLogin("claude-code", { kind: "code", code: "abc" }).then(
    () => "",
    (error: unknown) => (error instanceof Error ? error.message : ""),
  );
  expect(refused).toContain("Start the login again");
});

test("a status check that hangs keeps the last known status", async () => {
  const engines = createEngineRegistry({ AGENTHUB_ENGINE: "fake" }, []);
  const pi = engines.get("pi");
  if (pi === null) throw new Error("no fake pi");
  const setup = createSetupService({ engines, bus: createEventBus(), detectMs: 5 });
  expect((await setup.info("pi")).status.installed).toBe(true);
  Object.assign(pi.setup, { detect: () => new Promise(() => undefined) });
  expect((await setup.info("pi")).status.installed).toBe(true);
});

test("a recheck tells the pages about a login that ended", async () => {
  const engines = createEngineRegistry({ AGENTHUB_ENGINE: "fake" }, []);
  const bus = createEventBus();
  const setup = createSetupService({ engines, bus });
  const told: string[] = [];
  bus.subscribe((envelope) => {
    const info = readEvent(engineChanged, envelope);
    if (info !== null && !info.status.loggedIn) told.push(info.name);
  });
  engines.resetFake("codex", { installed: true, loggedIn: false });
  await setup.recheck();
  expect(told).toEqual(["codex"]);
});

test("a program that answers after the limit corrects the pages", async () => {
  const engines = createEngineRegistry({ AGENTHUB_ENGINE: "fake" }, []);
  const bus = createEventBus();
  const pi = engines.get("pi");
  if (pi === null) throw new Error("no fake pi");
  const slow = Promise.withResolvers<{ installed: boolean; loggedIn: boolean; version: null }>();
  Object.assign(pi.setup, { detect: () => slow.promise });
  const setup = createSetupService({ engines, bus, detectMs: 5 });
  expect((await setup.info("pi")).status.installed).toBe(false);
  const told = Promise.withResolvers<boolean>();
  bus.subscribe((envelope) => {
    told.resolve(readEvent(engineChanged, envelope)?.status.installed === true);
  });
  slow.resolve({ installed: true, loggedIn: true, version: null });
  expect(await told.promise).toBe(true);
});

test("an update waits for an install, a login and a check", async () => {
  const engines = createEngineRegistry({ AGENTHUB_ENGINE: "fake" }, []);
  const activity = createActivity();
  const setup = createSetupService({ engines, bus: createEventBus(), activity });
  const pi = engines.get("pi");
  if (pi === null) throw new Error("no fake pi");
  const installed = Promise.withResolvers<undefined>();
  Object.assign(pi.setup, { install: () => installed.promise });
  setup.install("pi");
  expect(activity.isIdle()).toBe(false);
  installed.resolve(undefined);
  await Bun.sleep(5);
  expect(activity.isIdle()).toBe(true);

  engines.resetFake("claude-code", { installed: true, loggedIn: false });
  setup.startLogin("claude-code");
  expect(activity.isIdle()).toBe(false);
  setup.startLogin("claude-code");
  setup.cancelLogin("claude-code");
  expect(activity.isIdle()).toBe(true);

  const check = setup.validate("codex");
  expect(activity.isIdle()).toBe(false);
  await check;
  expect(activity.isIdle()).toBe(true);
});
