import { expect, test } from "bun:test";
import type { LoginStep } from "../../../../../src/shared/engine-setup.ts";
import type { EnginePort } from "../../../../../src/shared/engine-port.ts";
import { validateEngine } from "../../../../../src/server/features/engines/validate.ts";
import { engine, request, run } from "./fixture.ts";

async function login(port: EnginePort): Promise<LoginStep[]> {
  const steps: LoginStep[] = [];
  const controller = new AbortController();
  await new Promise<void>((resolve) => {
    port.setup.login((step) => {
      steps.push(step);
      if (step.step === "done" || step.step === "failed") resolve();
    }, controller.signal);
  });
  controller.abort();
  return steps;
}

test("detect reads the version and the login", async () => {
  expect(await engine().setup.detect()).toEqual({ installed: true, loggedIn: true, version: "0.179.0" });
  expect(await engine("logged-out").setup.detect()).toMatchObject({ installed: true, loggedIn: false });
  expect(await engine("", { locate: () => null }).setup.detect()).toMatchObject({ installed: false });
  expect(await engine("", { locate: () => ["agenthub-no-such-program"] }).setup.detect()).toMatchObject({
    installed: false,
  });
});

test("the login opens the browser of this computer and waits", async () => {
  expect(await login(engine())).toEqual([
    { step: "waiting" },
    {
      step: "open-url",
      url: "https://auth.openai.com/oauth/authorize?x=1",
      code: null,
      where: "this-computer",
      then: "wait",
    },
    { step: "done" },
  ]);
});

test("a code for any device is the way when the browser login cannot start", async () => {
  expect((await login(engine("no-browser-login")))[1]).toEqual({
    step: "open-url",
    url: "https://auth.openai.com/codex/device",
    code: "ABCD-12345",
    where: "any-device",
    then: "wait",
  });
});

test("a refused login and a missing program end as failed", async () => {
  expect((await login(engine("login-refused"))).at(-1)).toMatchObject({ step: "failed", problem: "login" });
  expect((await login(engine("", { locate: () => null }))).at(-1)).toMatchObject({
    problem: "not-installed",
  });
});

test("the install asks nothing, and checks that the program is there", async () => {
  let env: Readonly<Record<string, string | undefined>> = {};
  let there = false;
  const port = engine("", {
    locate: () => (there ? ["codex"] : null),
    run: (_argv, options) => {
      env = options.env ?? {};
      return Promise.resolve({ exitCode: 0, stdout: "", stderr: "" });
    },
  });
  const install = (): Promise<unknown> =>
    port.setup
      .install(() => undefined, new AbortController().signal)
      .then(
        () => "installed",
        (error: unknown) => error,
      );
  expect(await install()).toBeInstanceOf(Error);
  there = true;
  expect(await install()).toBe("installed");
  expect(env["CODEX_NON_INTERACTIVE"]).toBe("1");
});

test("the check runs a real one-line turn", async () => {
  expect(await validateEngine(engine())).toEqual({ ok: true });
  expect(await validateEngine(engine("logged-out"))).toMatchObject({ ok: false, problem: "login" });
});

test("a login that the service refuses counts as no login, until a new login works", async () => {
  const port = engine();
  const error = '{"message":"no","codexErrorInfo":"unauthorized"}';
  await run(port, request(`error:${error}`));
  expect((await port.setup.detect()).loggedIn).toBe(false);
  await login(port);
  expect((await port.setup.detect()).loggedIn).toBe(true);
});

test("on Linux the screen that systemd knows counts as a browser", async () => {
  const answer = (stdout: string): EnginePort =>
    engine("", {
      platform: "linux",
      environment: { PATH: process.env["PATH"] ?? "" },
      run: () => Promise.resolve({ exitCode: 0, stdout, stderr: "" }),
    });
  expect((await login(answer("LANG=ca\nDISPLAY=:0\n")))[1]).toMatchObject({ where: "this-computer" });
  expect((await login(answer("LANG=ca\n")))[1]).toMatchObject({ where: "any-device" });
});
