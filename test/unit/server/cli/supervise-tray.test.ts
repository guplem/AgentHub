import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { CliContext } from "../../../../src/server/cli/command.ts";
import {
  portChooser,
  startSupervisorTray,
  type TrayActions,
} from "../../../../src/server/cli/supervise-tray.ts";
import { realSystem } from "../../../../src/server/platform/system.ts";
import { readStoredPort } from "../../../../src/server/platform/port.ts";
import { agenthubPaths } from "../../../../src/server/state/paths.ts";
import { otherAgentHub } from "./other-agent-hub.ts";
import { fakeLineProcess, type FakeLineProcess } from "../platform/tray/fake-line-process.ts";

let home: string;
beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "agenthub-supervise-tray-"));
});
afterEach(() => {
  rmSync(home, { recursive: true, force: true });
});

// Built like startCli does, with a Windows system and a sleep that does not wait.
function context(platform: NodeJS.Platform, env: Record<string, string> = {}): CliContext {
  return {
    argv: [],
    env: { AGENTHUB_LANG: "en", AGENTHUB_HOME: home, ...env },
    build: { version: "1.2.3", sha: "abc" },
    system: { ...realSystem(), platform, sleep: () => Bun.sleep(0) },
    out: () => undefined,
    err: () => undefined,
  };
}

function actions(): TrayActions & { restarts: number; logs: string[] } {
  const result = {
    restarts: 0,
    logs: [] as string[],
    restart: () => {
      result.restarts += 1;
    },
    quit: () => undefined,
    log: (message: string) => {
      result.logs.push(message);
    },
  };
  return result;
}

async function settle(): Promise<void> {
  for (let turn = 0; turn < 10; turn += 1) await Bun.sleep(0);
}

describe("portChooser", () => {
  test("stores the next free port and restarts once, even when called twice at once", async () => {
    const given = actions();
    // A closed supervisor ends the wait for the new address.
    const choose = portChooser(context("win32"), given, () => given.restarts > 0);
    await Promise.all([choose(), choose()]);
    expect(given.restarts).toBe(1);
    const stored = readStoredPort(agenthubPaths(home).portFile);
    expect(stored).not.toBeNull();
    expect(stored ?? 0).toBeGreaterThan(7460);
  });

  test("does nothing when AGENTHUB_PORT fixes the port", async () => {
    const given = actions();
    const choose = portChooser(context("win32", { AGENTHUB_PORT: "7499" }), given, () => true);
    await choose();
    expect(given.restarts).toBe(0);
    expect(readStoredPort(agenthubPaths(home).portFile)).toBeNull();
  });
});

describe("startSupervisorTray", () => {
  function starter(): {
    start: (...args: Parameters<FakeLineProcess["start"]>) => ReturnType<FakeLineProcess["start"]>;
    fakes: FakeLineProcess[];
  } {
    const fakes: FakeLineProcess[] = [];
    return {
      fakes,
      start: (command, options) => {
        const fake = fakeLineProcess();
        fakes.push(fake);
        return fake.start(command, options);
      },
    };
  }

  test("gives no tray on Linux", () => {
    const given = starter();
    expect(startSupervisorTray(context("linux"), actions(), given.start)).toBeNull();
    expect(given.fakes).toHaveLength(0);
  });

  test("on a Mac, osascript draws the icon in the menu bar", () => {
    const given = starter();
    expect(startSupervisorTray(context("darwin"), actions(), given.start)).not.toBeNull();
    expect(given.fakes[0]?.command.slice(0, 4)).toEqual(["/usr/bin/osascript", "-l", "JavaScript", "-e"]);
    expect(given.fakes[0]?.published[0]).toContain("Agent Hub: Starting");
  });

  test("gives no tray with AGENTHUB_TRAY=0", () => {
    const given = starter();
    expect(startSupervisorTray(context("win32", { AGENTHUB_TRAY: "0" }), actions(), given.start)).toBeNull();
    expect(given.fakes).toHaveLength(0);
  });

  test("starts again after the script ends by itself, at most 3 times", async () => {
    const given = starter();
    const tray = startSupervisorTray(context("win32", { AGENTHUB_PORT: "1" }), actions(), given.start);
    expect(tray).not.toBeNull();
    expect(given.fakes).toHaveLength(1);
    for (let count = 1; count <= 4; count += 1) {
      given.fakes[count - 1]?.end("boom");
      await settle();
    }
    expect(given.fakes).toHaveLength(4);
    await tray?.close();
  });

  test("never shows the Agent Hub of another person as this one", async () => {
    const other = otherAgentHub();
    const given = starter();
    const env = { AGENTHUB_PORT: String(other.port) };
    const tray = startSupervisorTray(context("win32", env), actions(), given.start);
    try {
      for (let wait = 0; wait < 200 && other.asked.length < 2; wait += 1) await Bun.sleep(5);
      expect(other.asked.length).toBeGreaterThan(0);
      await Bun.sleep(20);
      expect(given.fakes[0]?.published.join("\n")).not.toContain("working");
    } finally {
      await tray?.close();
      await other.stop();
    }
  });

  test("does not start again after close", async () => {
    const given = starter();
    const tray = startSupervisorTray(context("win32", { AGENTHUB_PORT: "1" }), actions(), given.start);
    await tray?.close();
    await settle();
    expect(given.fakes).toHaveLength(1);
  });
});
