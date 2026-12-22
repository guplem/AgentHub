import { expect, test } from "bun:test";
import { startClaudeLogin } from "../../../../../src/server/engine/claude-code/login.ts";
import type { TerminalProcess } from "../../../../../src/server/platform/terminal.ts";
import type { LoginStep } from "../../../../../src/shared/engine-setup.ts";

// A terminal that a test writes into, as `claude auth login` would.
function fakeTerminal(): {
  terminal: TerminalProcess;
  print: (text: string) => void;
  end: (code: number) => void;
  typed: string[];
  stopped: () => boolean;
} {
  let output = "";
  const listeners = new Set<() => void>();
  let finish: (code: number) => void = () => undefined;
  const typed: string[] = [];
  let stopped = false;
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
      stopped = true;
      finish(1);
    },
  };
  return {
    terminal,
    typed,
    stopped: () => stopped,
    print: (text) => {
      output += text;
      for (const listener of listeners) listener();
    },
    end: (code) => {
      finish(code);
    },
  };
}

const address = "https://claude.ai/oauth/authorize?code=true&client_id=x";
const settle = (): Promise<void> => Bun.sleep(5);

// Each start of the program gets its own terminal, as after a refused code.
function start(loggedIn: () => boolean): {
  steps: LoginStep[];
  runs: ReturnType<typeof fakeTerminal>[];
  flow: ReturnType<typeof startClaudeLogin>;
  commands: string[][];
  cancel: () => void;
} {
  const runs: ReturnType<typeof fakeTerminal>[] = [];
  const steps: LoginStep[] = [];
  const commands: string[][] = [];
  const controller = new AbortController();
  const flow = startClaudeLogin(
    {
      start: (command) => {
        commands.push([...command]);
        const fake = fakeTerminal();
        runs.push(fake);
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
    controller.signal,
  );
  return {
    steps,
    runs,
    flow,
    commands,
    cancel: () => {
      controller.abort();
    },
  };
}

type Started = ReturnType<typeof start>;

// Picks the subscription and prints its address.
async function atAddress(
  started: Started,
  option = "subscription",
): Promise<ReturnType<typeof fakeTerminal>> {
  await settle();
  await started.flow.advance({ kind: "choose", option });
  const fake = started.runs.at(-1);
  if (fake === undefined) throw new Error("the program did not start");
  fake.print(
    `Opening browser to sign in…\r\nIf the browser didn't open, visit:\r\n${address}\r\nPaste code here if prompted > `,
  );
  await settle();
  return fake;
}

test("it offers the subscription first, then the Console, and starts nothing before the choice", async () => {
  const { steps, commands } = start(() => false);
  await settle();
  expect(steps).toEqual([
    {
      step: "choose",
      options: [
        { id: "subscription", label: "Claude Pro / Max", needs: "account" },
        { id: "console", label: "Anthropic Console", needs: "account" },
      ],
    },
  ]);
  expect(commands).toEqual([]);
});

test("each choice runs the program's own login, and shows its address for any device", async () => {
  for (const [option, flag] of [
    ["subscription", "--claudeai"],
    ["console", "--console"],
  ] as const) {
    const started = start(() => false);
    await atAddress(started, option);
    expect(started.commands).toEqual([["claude", "auth", "login", flag]]);
    expect(started.steps.at(-1)).toEqual({
      step: "open-url",
      url: address,
      code: null,
      then: "paste",
      where: "any-device",
    });
  }
});

test("the pasted code goes to the program; its good end with a login is done", async () => {
  let logged = false;
  const started = start(() => logged);
  const fake = await atAddress(started);
  const answering = started.flow.advance({ kind: "code", code: " abc123 " });
  await settle();
  expect(fake.typed).toEqual(["abc123", "\r"]);
  logged = true;
  fake.end(0);
  await answering;
  expect(started.steps.map((step) => step.step).slice(-2)).toEqual(["waiting", "done"]);
});

test("a refused code ends the program: it starts again and shows the new address with the problem", async () => {
  // An older login still counts, so only the program's end tells that this code was refused.
  const started = start(() => true);
  const fake = await atAddress(started);
  const answering = started.flow.advance({ kind: "code", code: "bad" });
  await settle();
  fake.print("Couldn't log in: That code wasn't accepted. It may be incomplete, expired, already used.\r\n");
  fake.end(1);
  await settle();
  started.runs.at(-1)?.print(`${address}&state=2\r\n`);
  await answering;
  expect(started.commands).toHaveLength(2);
  expect(started.commands[1]).toEqual(["claude", "auth", "login", "--claudeai"]);
  expect(started.steps.at(-1)).toMatchObject({
    step: "open-url",
    url: `${address}&state=2`,
    problem: "expired",
  });
});

test("an older program that waits after a refused code is stopped and started again", async () => {
  const started = start(() => false);
  const fake = await atAddress(started);
  const answering = started.flow.advance({ kind: "code", code: "bad" });
  await settle();
  fake.print("OAuth error: Invalid code. Press Enter to retry.\r\n");
  await settle();
  expect(fake.stopped()).toBe(true);
  started.runs.at(-1)?.print(`${address}&state=2\r\n`);
  await answering;
  expect(started.steps.at(-1)).toMatchObject({ step: "open-url", problem: "expired" });
});

test("another bad end after a code says what the program said, without the code", async () => {
  const started = start(() => false);
  const fake = await atAddress(started);
  const answering = started.flow.advance({ kind: "code", code: "secret-code" });
  await settle();
  fake.print(
    "secret-code\r\nCouldn't log in: your organization does not allow it.\r\nPaste code > secret-code\r\n",
  );
  fake.end(1);
  await answering;
  expect(started.steps.at(-1)).toEqual({
    step: "failed",
    problem: "failed",
    detail: "Couldn't log in: your organization does not allow it.",
  });
});

test("a login in the browser of this computer ends the program by itself", async () => {
  const started = start(() => true);
  const fake = await atAddress(started);
  fake.end(0);
  await settle();
  expect(started.steps.at(-1)).toEqual({ step: "done" });
});

test("with no address in time, the person finishes in this computer's browser", async () => {
  const started = start(() => true);
  await settle();
  const choosing = started.flow.advance({ kind: "choose", option: "subscription" });
  await choosing;
  await Bun.sleep(260);
  expect(started.steps.at(-1)).toEqual({ step: "waiting", where: "this-computer" });
  started.runs[0]?.end(0);
  await settle();
  expect(started.steps.at(-1)).toEqual({ step: "done" });
});

test("a cancel stops the program and shows nothing more", async () => {
  const started = start(() => false);
  const fake = await atAddress(started);
  const before = started.steps.length;
  started.cancel();
  await settle();
  expect(fake.stopped()).toBe(true);
  expect(started.steps).toHaveLength(before);
});

test("a missing program, or one that cannot start, fails in plain words", async () => {
  for (const program of [null, "claude"]) {
    const steps: LoginStep[] = [];
    const flow = startClaudeLogin(
      {
        start: () => {
          throw new Error("Could not start claude.");
        },
        program,
        cwd: "/",
        environment: {},
        loggedIn: () => Promise.resolve(false),
      },
      (step) => steps.push(step),
      new AbortController().signal,
    );
    await settle();
    if (program !== null) await flow.advance({ kind: "choose", option: "subscription" });
    expect(steps.at(-1)).toEqual(
      program === null
        ? { step: "failed", problem: "not-installed", detail: "" }
        : { step: "failed", problem: "failed", detail: "Could not start claude." },
    );
  }
});

test("a code that is not whole keeps the login and its address, to paste again", async () => {
  const started = start(() => true);
  const fake = await atAddress(started);
  const answering = started.flow.advance({ kind: "code", code: "half" });
  await settle();
  // The echo comes in pieces, on the line of the first prompt.
  fake.print("ha");
  await settle();
  expect(started.steps.at(-1)?.step).toBe("waiting");
  fake.print("lf\r\nThat doesn't look like the full code. Copy all of it.\r\nPaste code here if prompted > ");
  await answering;
  expect(started.steps.at(-1)).toMatchObject({ step: "open-url", url: address, problem: "wrong-code" });
  expect(started.commands).toHaveLength(1);
  const again = started.flow.advance({ kind: "code", code: "half#whole" });
  await settle();
  fake.end(0);
  await again;
  expect(started.steps.at(-1)).toEqual({ step: "done" });
});

test("an address that comes in two pieces shows only when it is whole", async () => {
  const started = start(() => false);
  await settle();
  await started.flow.advance({ kind: "choose", option: "subscription" });
  const fake = started.runs[0];
  fake?.print("visit:\r\nhttps://claude.ai/oauth/authorize?code=tr");
  await settle();
  expect(started.steps.at(-1)).toEqual({ step: "waiting" });
  fake?.print("ue&state=1\r\n");
  await settle();
  expect(started.steps.at(-1)).toMatchObject({ url: "https://claude.ai/oauth/authorize?code=true&state=1" });
});

test("a status check that fails after the login ends the login, and never the server", async () => {
  const started = start(() => {
    throw new Error("too many open files");
  });
  const fake = await atAddress(started);
  fake.end(0);
  await settle();
  expect(started.steps.at(-1)).toMatchObject({ step: "failed", detail: "too many open files" });
});

test("in pipes, as on Windows, claude asks again with a line and no new prompt", async () => {
  for (const words of [
    "That doesn't look like the full code. Copy all of it, including the # in the middle.",
    "That's a web address, not the code. If it's a sign-in link, open it in your browser.",
  ]) {
    const started = start(() => false);
    const fake = await atAddress(started);
    const answering = started.flow.advance({ kind: "code", code: "half" });
    await settle();
    fake.print(` ${words}\r\n\r\n`);
    await answering;
    expect(started.steps.at(-1)).toMatchObject({ step: "open-url", url: address, problem: "wrong-code" });
  }
});
