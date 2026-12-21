import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { DesktopStatus } from "../../../../../src/shared/desktop.ts";
import { systemLineProcessStarter } from "../../../../../src/server/platform/line-process.ts";
import type { Language } from "../../../../../src/server/platform/texts.ts";
import {
  startPolls,
  startTray,
  trayCommand,
  type TrayChoice,
  type TrayOptions,
} from "../../../../../src/server/platform/tray/tray.ts";
import { trayView } from "../../../../../src/server/platform/tray/view.ts";
import { fakeLineProcess, type FakeLineProcess } from "./fake-line-process.ts";

function status(activity: DesktopStatus["activity"] = "idle"): DesktopStatus {
  return {
    app: "agenthub",
    version: "1.0.0",
    port: 7460,
    activity,
    supervised: true,
    pid: 1,
    startedAt: "2026-01-01T00:00:00.000Z",
  };
}

// Lets every promise that can move, move.
async function settle(): Promise<void> {
  for (let turn = 0; turn < 10; turn += 1) await Bun.sleep(0);
}

interface Harness {
  readonly fake: FakeLineProcess;
  readonly options: TrayOptions;
  readonly choices: TrayChoice[];
  readonly logs: string[];
  // The answers that the next reads give.
  answers: (DesktopStatus | null | Error)[];
  // Lets the pending poll wait end, and waits for the next read.
  nextPoll(): Promise<void>;
  // The tooltip of each view that the child got.
  tooltips(): string[];
}

function harness(overrides: Partial<TrayOptions> = {}): Harness {
  const fake = fakeLineProcess();
  const choices: TrayChoice[] = [];
  const logs: string[] = [];
  const waits: (() => void)[] = [];
  const state: { answers: (DesktopStatus | null | Error)[] } = { answers: [status()] };
  const options: TrayOptions = {
    start: fake.start,
    command: ["powershell"],
    cwd: ".",
    environment: {},
    viewFile: "view.json",
    language: "en",
    languageFixed: false,
    canChangePort: true,
    read: () => {
      const next = state.answers.length > 1 ? state.answers.shift() : state.answers[0];
      return next instanceof Error ? Promise.reject(next) : Promise.resolve(next ?? null);
    },
    onChoice: (choice) => choices.push(choice),
    sleep: () =>
      new Promise<void>((resolve) => {
        waits.push(resolve);
      }),
    log: (message) => logs.push(message),
    ...overrides,
  };
  return {
    fake,
    options,
    choices,
    logs,
    get answers() {
      return state.answers;
    },
    set answers(value) {
      state.answers = value;
    },
    nextPoll: async () => {
      waits.shift()?.();
      await settle();
    },
    tooltips: () => fake.published.map((line) => (JSON.parse(line) as { tooltip: string }).tooltip),
  };
}

describe("startTray", () => {
  test("shows starting, then running after the first answer", async () => {
    const test = harness();
    const tray = startTray(test.options);
    expect(test.tooltips()).toEqual(["Agent Hub: Starting…"]);
    await settle();
    expect(test.tooltips()).toEqual(["Agent Hub: Starting…", "Agent Hub: Ready. Click to open"]);
    await tray?.close();
  });

  test("publishes only when the view changes", async () => {
    const test = harness();
    const tray = startTray(test.options);
    await settle();
    await test.nextPoll();
    await test.nextPoll();
    expect(test.fake.published).toHaveLength(2);
    test.answers = [status("working")];
    await test.nextPoll();
    expect(test.tooltips().at(-1)).toBe("Agent Hub: An agent is working");
    expect(test.fake.published).toHaveLength(3);
    await tray?.close();
  });

  test("setPhase drops an answer that started before it", async () => {
    let release: (value: DesktopStatus | null) => void = () => undefined;
    const test = harness({
      read: () =>
        new Promise((resolve) => {
          release = resolve;
        }),
    });
    const tray = startTray(test.options);
    await settle();
    tray?.setPhase({ kind: "waiting", afterMs: 5_000 });
    release(status());
    await settle();
    expect(test.tooltips().at(-1)).toBe("Agent Hub: Stopped on an error. Starts again in 5 s");
    expect(test.tooltips().join("|")).not.toContain("Ready");
    await tray?.close();
  });

  test("a new start forgets the answer of the server before it", async () => {
    const test = harness();
    const tray = startTray(test.options);
    await settle();
    tray?.setPhase({ kind: "starting" });
    expect(test.tooltips().at(-1)).toBe("Agent Hub: Starting…");
    await tray?.close();
  });

  test("a lang line switches the labels, unless the language is fixed", async () => {
    const free = harness();
    const freeTray = startTray(free.options);
    await settle();
    free.fake.push("lang:es");
    await settle();
    expect(free.tooltips().at(-1)).toBe("Agent Hub: Listo. Haz clic para abrir");
    expect((JSON.parse(free.fake.published.at(-1) ?? "") as { labels: { quit: string } }).labels.quit).toBe(
      "Cerrar Agent Hub",
    );
    await freeTray?.close();

    const fixed = harness({ languageFixed: true, language: "ca" satisfies Language });
    const fixedTray = startTray(fixed.options);
    await settle();
    fixed.fake.push("lang:es");
    await settle();
    expect(fixed.tooltips().at(-1)).toBe("Agent Hub: A punt. Fes clic per obrir");
    await fixedTray?.close();
  });

  test("a lang line with an unknown language changes nothing", async () => {
    const test = harness();
    const tray = startTray(test.options);
    await settle();
    const before = test.fake.published.length;
    test.fake.push("lang:xx");
    await settle();
    expect(test.fake.published).toHaveLength(before);
    expect(test.choices).toEqual([]);
    await tray?.close();
  });

  test("choices reach onChoice and unknown lines are ignored", async () => {
    const test = harness();
    const tray = startTray(test.options);
    for (const line of ["open", "bogus", "restart", "", "port", "quit"]) test.fake.push(line);
    await settle();
    expect(test.choices).toEqual(["open", "restart", "port", "quit"]);
    await tray?.close();
  });

  test("a throwing onChoice does not end the icon", async () => {
    const test = harness({
      onChoice: () => {
        throw new Error("boom");
      },
    });
    const tray = startTray(test.options);
    test.fake.push("open");
    await settle();
    expect(test.logs).toEqual(["The tray menu choice open failed: boom"]);
    expect(tray?.alive()).toBe(true);
    await tray?.close();
  });

  test("a start with no answer for about a minute shows as not answering", async () => {
    const test = harness();
    test.answers = [null];
    const tray = startTray(test.options);
    await settle();
    for (let poll = 1; poll < startPolls - 1; poll += 1) await test.nextPoll();
    expect(test.tooltips()).toEqual(["Agent Hub: Starting…"]);
    await test.nextPoll();
    expect(test.tooltips()).toEqual([
      "Agent Hub: Starting…",
      "Agent Hub: Not answering. Right-click, then Restart",
    ]);
    await tray?.close();
  });

  test("a read that fails is logged and counts as no answer", async () => {
    const test = harness();
    test.answers = [new Error("down")];
    const tray = startTray(test.options);
    await settle();
    expect(test.logs).toEqual(["The tray icon could not read the status: down"]);
    await tray?.close();
  });

  test("a script that cannot start gives no tray", () => {
    const test = harness({
      start: () => {
        throw new Error("no powershell");
      },
    });
    expect(startTray(test.options)).toBeNull();
    expect(test.logs).toEqual(["The tray icon did not start: no powershell"]);
  });

  test("a script that ends by itself is closed and logged", async () => {
    const test = harness();
    const tray = startTray(test.options);
    await settle();
    test.fake.end("it broke\n");
    await settle();
    expect(tray?.alive()).toBe(false);
    expect(test.fake.closed()).toBe(true);
    expect(test.logs).toEqual(["The tray icon stopped: it broke"]);
  });

  test("a view whose publish failed is published again on the next poll, in every phase", async () => {
    const test = harness();
    let accept = false;
    const start = test.options.start;
    const tray = startTray({
      ...test.options,
      start: (command, options) => {
        const child = start(command, options);
        return {
          ...child,
          publish: (line) => (accept ? child.publish(line) : false),
        };
      },
    });
    await settle();
    tray?.setPhase({ kind: "port_taken", port: 7460 });
    await settle();
    expect(test.fake.published).toEqual([]);
    accept = true;
    await test.nextPoll();
    expect(test.tooltips()).toHaveLength(1);
    expect(test.tooltips()[0]).toContain("7460");
    await tray?.close();
  });

  test("ended settles when the script ends by itself, and after a close", async () => {
    const test = harness();
    const tray = startTray(test.options);
    let settled = false;
    void tray?.ended.then(() => {
      settled = true;
    });
    await settle();
    expect(settled).toBe(false);
    test.fake.end();
    await settle();
    expect(settled).toBe(true);

    const other = harness();
    const closing = startTray(other.options);
    await closing?.close();
    await closing?.ended;
  });

  test("close closes the child, stops the icon and publishes nothing more", async () => {
    const test = harness();
    const tray = startTray(test.options);
    await settle();
    await tray?.close();
    expect(test.fake.closed()).toBe(true);
    expect(tray?.alive()).toBe(false);
    const count = test.fake.published.length;
    tray?.setPhase({ kind: "stopped" });
    expect(test.fake.published).toHaveLength(count);
  });
});

describe("trayCommand", () => {
  const command = trayCommand("C:\\Windows");

  test("runs Windows PowerShell from System32 with the flags that WinForms needs", () => {
    expect(command[0]).toBe("C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe");
    expect(command).toContain("-Sta");
    expect(command).toContain("-NoProfile");
    expect(command).toContain("-NonInteractive");
    const input = command.indexOf("-InputFormat");
    expect(command[input + 1]).toBe("None");
    const style = command.indexOf("-WindowStyle");
    expect(command[style + 1]).toBe("Hidden");
  });

  test("carries the script as base64 UTF-16LE, within the command line limit", () => {
    expect(command.at(-2)).toBe("-EncodedCommand");
    const script = Buffer.from(command.at(-1) ?? "", "base64").toString("utf16le");
    expect(script).toContain("NotifyIcon");
    expect(command.join(" ").length).toBeLessThan(32_767);
  });
});

describe.if(process.platform === "win32")("tray.ps1 on Windows", () => {
  const systemRoot = process.env["SystemRoot"] ?? "C:\\Windows";
  const environment: Record<string, string> = {};
  for (const [name, value] of Object.entries(process.env)) {
    if (value !== undefined && name.toLowerCase() !== "psmodulepath") environment[name] = value;
  }
  let folder: string;
  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), "agenthub-tray-"));
  });
  afterEach(() => {
    rmSync(folder, { recursive: true, force: true });
  });

  test("the script has no parse error", async () => {
    const script = join(import.meta.dir, "../../../../../src/server/platform/tray/tray.ps1");
    const command = `$errors = $null; [void][System.Management.Automation.Language.Parser]::ParseFile('${script}', [ref]$null, [ref]$errors); $errors.Count`;
    const run = Bun.spawnSync([
      `${systemRoot}\\System32\\WindowsPowerShell\\v1.0\\powershell.exe`,
      "-NoProfile",
      "-NonInteractive",
      "-Command",
      command,
    ]);
    expect(run.stdout.toString().trim()).toBe("0");
  });

  test("the script shows a view from the file, and ends with no other error when the file goes", async () => {
    // The trace shows how far the script got, if it fails.
    const child = systemLineProcessStarter(trayCommand(systemRoot), {
      cwd: folder,
      environment: { ...environment, AGENTHUB_TRAY_TRACE: "1" },
      lineFile: join(folder, "tray-view.json"),
    });
    let exitCode: number | null = null;
    void child.exited.then((code) => {
      exitCode = code;
    });
    const count = (text: string): number => child.stderrTail().split(text).length - 1;
    const report = (): string => `exit code ${String(exitCode)}, error output:\n${child.stderrTail()}`;
    // One deadline for all the waits: a test runner's taskbar can take seconds for each change.
    const deadline = Date.now() + 120_000;
    const waitUntil = async (done: () => boolean): Promise<void> => {
      while (!done() && exitCode === null && Date.now() < deadline) await Bun.sleep(100);
      if (!done()) throw new Error(`The tray script did not get there. ${report()}`);
    };
    try {
      const view = JSON.stringify(
        trayView({ phase: { kind: "running" }, status: status(), language: "en", canChangePort: true }),
      );
      // A write fails while the script reads the file: it goes again.
      await waitUntil(() => child.publish(view));
      await waitUntil(() => count("trace: view shown") > 0);
      // A line that is not JSON makes the script write an error, and the script runs on.
      await waitUntil(() => child.publish("not json"));
      await waitUntil(() => count("could not show a view") > 0);
    } finally {
      // A script that still runs would keep the test folder locked.
      await child.close(30_000);
      await child.exited;
    }
    expect(report()).toStartWith("exit code 0,");
    expect(report()).toContain("trace: view file removed");
    expect(report()).not.toContain("Exception calling");
  }, 180_000);
});
