import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { stopSharing } from "../../../../../src/server/features/remote/index.ts";
import type { RunCommand } from "../../../../../src/server/platform/command.ts";

let home = "";
beforeEach(async () => {
  home = await mkdtemp(join(tmpdir(), "agenthub-access-"));
  await mkdir(join(home, "state"));
});
afterEach(() => rm(home, { recursive: true, force: true }));

test("an uninstall takes the address inside Tailscale away, when there is one", async () => {
  const calls: string[] = [];
  const run: RunCommand = (command, options) => {
    calls.push(
      `${command.slice(1).join(" ")}, ${options.timeoutMs <= 10_000 ? "a short limit" : "a long limit"}`,
    );
    return Promise.reject(new Error("it did not answer"));
  };
  const file = join(home, "state", "remote.access.json");
  await stopSharing(home, {}, "linux", run);
  // An earlier version kept no port.
  await writeFile(file, JSON.stringify({ wasReady: true }));
  await stopSharing(home, {}, "linux", run);
  expect(calls).toEqual([]);
  await writeFile(file, JSON.stringify({ wasReady: true, port: 7460 }));
  await stopSharing(home, {}, "linux", run);
  expect(calls).toEqual(["serve --https=7460 off, a short limit"]);
});
