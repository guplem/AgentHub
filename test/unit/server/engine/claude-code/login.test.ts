import { expect, test } from "bun:test";
import { startConsoleLogin } from "../../../../../src/server/engine/claude-code/login.ts";
import type { TerminalProcess } from "../../../../../src/server/platform/terminal.ts";
import type { LoginStep } from "../../../../../src/shared/engine-setup.ts";

// A terminal that a test writes into, as `claude auth login --console` would.
function fakeTerminal(): {
  terminal: TerminalProcess;
  print: (text: string) => void;
  end: (code: number) => void;
  typed: string[];
} {
  let output = "";
  const listeners = new Set<() => void>();
  let finish: (code: number) => void = () => undefined;
  const typed: string[] = [];
  const terminal: TerminalProcess = {
    output: () => output,
    received: () => output.length,
    onOutput: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    write: (text) => typed.push(text),
    exited: new Promise((resolve) => {
      finish = resolve;
    }),
    stop: () => {
      finish(1);
    },
  };
  return {
    terminal,
    typed,
    print: (text) => {
      output += text;
      for (const listener of listeners) listener();
    },
    end: (code) => {
      finish(code);
    },
  };
}

const address = "https://console.anthropic.com/oauth/authorize?code=true&client_id=x";

function start(loggedIn: () => boolean): {
  steps: LoginStep[];
  fake: ReturnType<typeof fakeTerminal>;
  flow: ReturnType<typeof startConsoleLogin>;
  commands: string[][];
} {
  const fake = fakeTerminal();
  const steps: LoginStep[] = [];
  const commands: string[][] = [];
  const flow = startConsoleLogin(
    {
      start: (command) => {
        commands.push([...command]);
        return fake.terminal;
      },
      program: "claude",
      cwd: "/home/ana",
      environment: {},
      loggedIn: () => Promise.resolve(loggedIn()),
      enterPauseMs: 0,
      waitMs: 200,
      addressMs: 200,
    },
    (step) => steps.push(step),
    new AbortController().signal,
  );
  return { steps, fake, flow, commands };
}

const settle = (): Promise<void> => Bun.sleep(5);

test("it runs the Console login and shows its address, to open on any device", async () => {
  const { steps, fake, commands } = start(() => false);
  fake.print(
    `Browser didn't open? Use the url below to sign in:\r\n\r\n${address}\r\n\r\nPaste code here if prompted > `,
  );
  await settle();
  expect(commands[0]).toEqual(["claude", "auth", "login", "--console"]);
  expect(steps.at(-1)).toEqual({
    step: "open-url",
    url: address,
    code: null,
    then: "paste",
    where: "any-device",
  });
});

test("the pasted code goes to the program; its end with a login is done", async () => {
  let logged = false;
  const { steps, fake, flow } = start(() => logged);
  fake.print(`${address}\r\n`);
  await settle();
  const answering = flow.advance({ kind: "code", code: " abc123 " });
  await settle();
  expect(fake.typed).toEqual(["abc123", "\r"]);
  logged = true;
  fake.end(0);
  await answering;
  expect(steps.map((step) => step.step).slice(-2)).toEqual(["waiting", "done"]);
});

test("a refused code shows the new address again with the problem", async () => {
  const { steps, fake, flow } = start(() => false);
  fake.print(`${address}\r\n`);
  await settle();
  const answering = flow.advance({ kind: "code", code: "bad" });
  await settle();
  fake.print("OAuth error: Invalid code. Press Enter to retry.\r\n");
  await settle();
  fake.print(`${address}&state=2\r\n`);
  await answering;
  expect(steps.at(-1)).toMatchObject({ step: "open-url", url: `${address}&state=2`, problem: "wrong-code" });
});

test("a login in the browser of this computer ends the program by itself", async () => {
  const { steps, fake } = start(() => true);
  fake.print(`${address}\r\n`);
  await settle();
  fake.end(0);
  await settle();
  expect(steps.at(-1)).toEqual({ step: "done" });
});

test("with no address in time, the person finishes in this computer's browser", async () => {
  const { steps, fake } = start(() => true);
  await Bun.sleep(260);
  expect(steps.at(-1)).toEqual({ step: "waiting", where: "this-computer" });
  fake.end(0);
  await settle();
  expect(steps.at(-1)).toEqual({ step: "done" });
});

test("a program that cannot start fails in plain words, with no crash", async () => {
  const steps: LoginStep[] = [];
  startConsoleLogin(
    {
      start: () => {
        throw new Error("Could not start claude.");
      },
      program: "claude",
      cwd: "/",
      environment: {},
      loggedIn: () => Promise.resolve(false),
    },
    (step) => steps.push(step),
    new AbortController().signal,
  );
  await settle();
  expect(steps).toEqual([{ step: "failed", problem: "failed", detail: "Could not start claude." }]);
});
