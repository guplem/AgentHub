import { expect, test } from "bun:test";
import { validateEngine } from "../../../../../src/server/features/engines/validate.ts";
import type { EnginePort } from "../../../../../src/shared/engine-port.ts";
import type { LoginStep } from "../../../../../src/shared/engine-setup.ts";
import { engine, request, run } from "./fixture.ts";

const page = {
  step: "open-url",
  url: "https://accounts.google.com/o/oauth2/auth?client_id=1&state=2",
  code: null,
  where: "any-device",
  then: "paste",
} as const;

// Logs in, and pastes the next code each time the page asks for one.
async function login(port: EnginePort, codes: string[]): Promise<LoginStep[]> {
  const steps: LoginStep[] = [];
  const controller = new AbortController();
  await new Promise<void>((resolve) => {
    const flow = port.setup.login((step) => {
      steps.push(step);
      if (step.step === "done" || step.step === "failed") resolve();
      const code = step.step === "open-url" ? codes.shift() : undefined;
      if (code !== undefined) queueMicrotask(() => void flow.advance({ kind: "code", code }));
    }, controller.signal);
  });
  controller.abort();
  return steps;
}

test("detect reads the version, and asks the program whether its login works", async () => {
  expect(await engine().setup.detect()).toEqual({ installed: true, loggedIn: true, version: "1.6.1" });
  expect(await engine("logged-out").setup.detect()).toMatchObject({ installed: true, loggedIn: false });
  expect(await engine("", { locate: () => null }).setup.detect()).toMatchObject({ installed: false });
  expect(await engine("", { locate: () => ["agenthub-no-such-program"] }).setup.detect()).toMatchObject({
    installed: false,
  });
});

test("the login shows an address for any device and takes the code", async () => {
  expect(await login(engine(), [" good "])).toEqual([
    { step: "waiting" },
    page,
    { step: "waiting" },
    { step: "done" },
  ]);
});

test("a wrong code asks again, with a new address", async () => {
  expect(await login(engine(), ["bad", "good"])).toEqual([
    { step: "waiting" },
    page,
    { step: "waiting" },
    { ...page, problem: "wrong-code" },
    { step: "waiting" },
    { step: "done" },
  ]);
});

test("with no network or no program, the login ends as failed", async () => {
  expect((await login(engine("offline"), [])).at(-1)).toMatchObject({ step: "failed", problem: "network" });
  expect((await login(engine("", { locate: () => null }), [])).at(-1)).toMatchObject({
    step: "failed",
    problem: "not-installed",
  });
});

test("the check runs a real one-line turn", async () => {
  expect(await validateEngine(engine())).toEqual({ ok: true });
  expect(await validateEngine(engine("logged-out"))).toMatchObject({ ok: false, problem: "login" });
});

test("a login that Google refuses counts as no login, until a new login works", async () => {
  const port = engine();
  await run(port, request("error:Error 401, Status: UNAUTHENTICATED"));
  expect((await port.setup.detect()).loggedIn).toBe(false);
  await login(port, ["good"]);
  expect((await port.setup.detect()).loggedIn).toBe(true);
});
