import { afterEach, beforeEach, expect, test } from "bun:test";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { storePort } from "../../../../src/server/platform/port.ts";
import { readStartProblem } from "../../../../src/server/platform/start-problem.ts";
import { cli, runningUrl, startCli } from "./harness.ts";

let home = "";
beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "agenthub-run-"));
});
afterEach(() => {
  rmSync(home, { recursive: true, force: true });
});

const env = (): Record<string, string> => ({
  AGENTHUB_HOME: home,
  AGENTHUB_PORT: "0",
  AGENTHUB_ENGINE: "fake",
});

test("a quit request stops the server with the clean code, and frees the lock", async () => {
  const run = startCli(["run"], env());
  const url = await runningUrl(run);
  expect(existsSync(join(home, "state", "instance.lock"))).toBe(true);
  await fetch(`${url}/api/desktop/quit`, { method: "POST" });
  expect(await run.code).toBe(0);
  expect(existsSync(join(home, "state", "instance.lock"))).toBe(false);
});

// A question to the computer, such as to Tailscale or Windows PowerShell, can take long. Agent Hub was then
// away for as long after each stop, and the supervisor killed it.
test.skipIf(process.platform === "win32")(
  "a program that hangs does not keep a stopped server alive",
  async () => {
    const bin = join(home, "bin");
    mkdirSync(bin);
    writeFileSync(join(bin, "tailscale"), "#!/bin/sh\nexec sleep 30\n");
    chmodSync(join(bin, "tailscale"), 0o755);
    const main = resolve(import.meta.dir, "../../../../src/server/main.ts");
    const server = Bun.spawn([process.execPath, main, "run"], {
      env: {
        HOME: home,
        AGENTHUB_HOME: join(home, "data"),
        AGENTHUB_PORT: "0",
        PATH: `${bin}:/usr/bin:/bin`,
      },
      stdin: "ignore",
      stdout: "pipe",
      stderr: "inherit",
    });
    const reader = server.stdout.getReader();
    let out = "";
    while (!/127\.0\.0\.1:\d+/.test(out)) {
      const { done, value } = await reader.read();
      if (done) break;
      out += new TextDecoder().decode(value);
    }
    const url = /http:\/\/127\.0\.0\.1:\d+/.exec(out)?.[0] ?? "";
    await fetch(`${url}/api/desktop/quit`, { method: "POST" });
    const ended = await Promise.race([server.exited, Bun.sleep(4_000).then(() => "still there")]);
    server.kill("SIGKILL");
    expect(ended).toBe(0);
  },
  20_000,
);

test("a restart request stops the server with the restart code 4", async () => {
  const run = startCli(["run"], env());
  const url = await runningUrl(run);
  await fetch(`${url}/api/desktop/restart`, { method: "POST" });
  expect(await run.code).toBe(4);
});

test("a second Agent Hub on the same data home exits with code 3 and points to the first", async () => {
  mkdirSync(join(home, "state"), { recursive: true });
  const lock = join(home, "state", "instance.lock");
  writeFileSync(lock, "4242\nthis-boot\nheartbeat\n");
  // The live holder touches its lock at each beat.
  const sleep = (): Promise<void> => {
    const now = new Date(Date.now() + 1_000);
    utimesSync(lock, now, now);
    return Promise.resolve();
  };
  const { code, err } = await cli(["run"], env(), {
    pid: 5151,
    bootId: "this-boot",
    isProcessAlive: () => true,
    sleep,
  });
  expect(code).toBe(3);
  expect(err).toContain("already running");
});

test("a taken port exits with code 5, says so in plain words, and leaves the problem for status", async () => {
  const blocker = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: () => new Response("") });
  const port = blocker.port ?? 0;
  await storePort(join(home, "state", "port.json"), port);
  const stored = { AGENTHUB_HOME: home, AGENTHUB_ENGINE: "fake" };
  const result = await cli(["run"], stored);
  expect(result.code).toBe(5);
  expect(result.err).toContain(`another program uses port ${String(port)}`);
  expect(result.err).toContain("agenthub port next");
  expect(readStartProblem(join(home, "state", "start-problem.json"))).toMatchObject({
    kind: "port_taken",
    port,
  });

  const status = await cli(["status"], stored);
  await blocker.stop(true);
  expect(status.code).toBe(1);
  expect(status.out).toContain(`another program uses port ${String(port)}`);
  expect(status.out).toContain("agenthub port next");
});

test("a good start removes the problem of an earlier start", async () => {
  mkdirSync(join(home, "state"), { recursive: true });
  writeFileSync(
    join(home, "state", "start-problem.json"),
    JSON.stringify({ kind: "port_taken", port: 1, at: "2026-01-01T00:00:00.000Z" }),
  );
  const run = startCli(["run"], env());
  const url = await runningUrl(run);
  expect(readStartProblem(join(home, "state", "start-problem.json"))).toBeNull();
  await fetch(`${url}/api/desktop/quit`, { method: "POST" });
  await run.code;
});

test("a bad AGENTHUB_PORT exits with code 2", async () => {
  const { code, err } = await cli(["run"], { ...env(), AGENTHUB_PORT: "nope" });
  expect(code).toBe(2);
  expect(err).toContain("AGENTHUB_PORT");
});

test("with AGENTHUB_PORT, a taken port points to that variable, not to agenthub port", async () => {
  const blocker = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: () => new Response("") });
  const result = await cli(["run"], { ...env(), AGENTHUB_PORT: String(blocker.port) });
  await blocker.stop(true);
  expect(result.code).toBe(5);
  expect(result.err).toContain("AGENTHUB_PORT");
  expect(result.err).not.toContain("agenthub port next");
});

test("a stop signal frees the lock and ends with the clean code", async () => {
  const run = startCli(["run"], env());
  await runningUrl(run);
  process.emit("SIGTERM");
  expect(await run.code).toBe(0);
  expect(existsSync(join(home, "state", "instance.lock"))).toBe(false);
});

test("a stop signal during the lock check ends at once and leaves no lock", async () => {
  mkdirSync(join(home, "state"), { recursive: true });
  const lock = join(home, "state", "instance.lock");
  // A dead-looking holder whose pid lives: the start watches the lock for a minute.
  writeFileSync(lock, "4242\n\nheartbeat\n");
  const run = startCli(["run"], env(), { pid: 5151, bootId: null, isProcessAlive: () => true });
  await Bun.sleep(50);
  process.emit("SIGINT");
  expect(await run.code).toBe(0);
  await Bun.sleep(50);
  expect(readFileSync(lock, "utf-8").split("\n")[0]).toBe("4242");
});
