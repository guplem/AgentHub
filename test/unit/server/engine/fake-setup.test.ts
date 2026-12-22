import { expect, test } from "bun:test";
import { createFakeSetup, type FakeSetup } from "../../../../src/server/engine/fake-setup.ts";
import type { EngineName } from "../../../../src/shared/engine-port.ts";
import { SetupError, type LoginFlow, type LoginStep } from "../../../../src/shared/engine-setup.ts";

async function settle(): Promise<void> {
  for (let i = 0; i < 5; i++) await Bun.sleep(0);
}

function login(name: EngineName): { setup: FakeSetup; steps: LoginStep[]; flow: LoginFlow } {
  const setup = createFakeSetup(name, { delayMs: 0, selfFinishMs: 1 });
  setup.reset({ installed: true, loggedIn: false });
  const steps: LoginStep[] = [];
  const flow = setup.login((step) => steps.push(step), new AbortController().signal);
  return { setup, steps, flow };
}

test("install reports its phases, then the program is there", async () => {
  const setup = createFakeSetup("pi", { delayMs: 0 });
  setup.reset({ installed: false, loggedIn: false });
  expect(await setup.detect()).toEqual({ installed: false, loggedIn: false, version: null });
  const phases: string[] = [];
  await setup.install((update) => phases.push(update.phase), new AbortController().signal);
  expect(phases).toContain("downloading");
  expect(phases.at(-1)).toBe("checking");
  expect((await setup.detect()).installed).toBe(true);
});

test("a scripted install failure is a network problem, once", async () => {
  const setup = createFakeSetup("pi", { delayMs: 0 });
  setup.reset({ installed: false, loggedIn: false, installFails: true });
  const signal = new AbortController().signal;
  const error: unknown = await setup.install(() => undefined, signal).catch((caught: unknown) => caught);
  expect(error instanceof SetupError && error.problem).toBe("network");
  await setup.install(() => undefined, signal);
  expect((await setup.detect()).installed).toBe(true);
});

test("a scripted wait keeps the install at half, until it is stopped", async () => {
  const setup = createFakeSetup("pi", { delayMs: 0 });
  setup.reset({ installed: false, loggedIn: false, installWaits: true });
  const stop = new AbortController();
  const percents: (number | null)[] = [];
  const ended = setup
    .install((state) => {
      percents.push(state.percent);
    }, stop.signal)
    .catch(() => "stopped");
  // Longer than the whole install takes with no delay.
  await Bun.sleep(50);
  expect(percents.at(-1)).toBe(50);
  stop.abort();
  expect(await ended).toBe("stopped");
});

test("claude-code: choose the account, open the address, paste the code, a wrong code is refused", async () => {
  const { setup, steps, flow } = login("claude-code");
  await settle();
  expect(steps.at(-1)?.step).toBe("choose");
  await flow.advance({ kind: "choose", option: "subscription" });
  expect(steps.at(-1)).toMatchObject({ step: "open-url", then: "paste" });
  await flow.advance({ kind: "code", code: "wrong" });
  expect(steps.at(-1)).toMatchObject({ step: "open-url", problem: "wrong-code" });
  await flow.advance({ kind: "code", code: "abc" });
  expect(steps.map((step) => step.step).slice(-2)).toEqual(["waiting", "done"]);
  expect((await setup.detect()).loggedIn).toBe(true);
});

test("codex: a code to type on the page, then the login ends by itself", async () => {
  const { steps } = login("codex");
  await settle();
  expect(steps[0]).toMatchObject({ step: "open-url", code: "ABCD-1234", then: "wait" });
  await Bun.sleep(5);
  expect(steps.at(-1)?.step).toBe("done");
});

test("pi: choose a provider, then paste its key", async () => {
  const { steps, flow } = login("pi");
  await settle();
  expect(steps[0]?.step).toBe("choose");
  await flow.advance({ kind: "choose", option: "openrouter:api_key" });
  expect(steps.at(-1)).toMatchObject({ step: "enter-key", label: "OpenRouter" });
  await flow.advance({ kind: "key", key: "sk-example" });
  expect(steps.at(-1)?.step).toBe("done");
});

test("a login of a missing program fails as not installed", async () => {
  const setup = createFakeSetup("claude-code", { delayMs: 0 });
  setup.reset({ installed: false, loggedIn: false });
  const steps: LoginStep[] = [];
  setup.login((step) => steps.push(step), new AbortController().signal);
  await settle();
  expect(steps).toEqual([{ step: "failed", problem: "not-installed", detail: "" }]);
});
