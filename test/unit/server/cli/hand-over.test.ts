import { expect, test } from "bun:test";
import { handOver } from "../../../../src/server/cli/hand-over.ts";
import type { Spawner } from "../../../../src/server/platform/background.ts";
import { realSystem } from "../../../../src/server/platform/system.ts";

// launchd can refuse a program that took the place of the one it loaded, so the entry loads again.
test("after an update on a Mac, `start` of the new program takes over, apart from launchd", async () => {
  const calls: Parameters<Spawner>[] = [];
  const spawn: Spawner = (...call) => {
    calls.push(call);
    return Promise.resolve(0);
  };
  const system = { ...realSystem(), platform: "darwin" as const, self: ["/bin/agenthub"], spawn };
  expect(await handOver(system, { AGENTHUB_LAUNCHD: "1", AGENTHUB_LANG: "ca" })).toBe(true);
  expect(calls).toHaveLength(1);
  const [command, options] = calls[0]!;
  expect(command).toEqual(["/bin/agenthub", "start"]);
  expect(options.detached).toBe(true);
  expect(options.env["AGENTHUB_LANG"]).toBe("ca");
  expect(options.env["AGENTHUB_LAUNCHD"]).toBeUndefined();
});

test("elsewhere a new supervisor starts at once", async () => {
  const calls: (readonly string[])[] = [];
  const spawn: Spawner = (command) => {
    calls.push(command);
    return Promise.resolve(0);
  };
  const system = { ...realSystem(), platform: "linux" as const, self: ["/bin/agenthub"], spawn };
  expect(await handOver(system, {})).toBe(true);
  expect(calls).toEqual([["/bin/agenthub", "supervise"]]);
});
