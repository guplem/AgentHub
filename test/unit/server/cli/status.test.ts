import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { cli, runningUrl, startCli } from "./harness.ts";
import { otherAgentHub } from "./other-agent-hub.ts";

let home = "";
beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "agenthub-status-"));
});
afterEach(() => {
  rmSync(home, { recursive: true, force: true });
});

async function freePort(): Promise<number> {
  const probe = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: () => new Response("") });
  const port = probe.port ?? 0;
  await probe.stop(true);
  return port;
}

test("status names the address and says that no agent works", async () => {
  const port = String(await freePort());
  const env = { AGENTHUB_HOME: home, AGENTHUB_PORT: port, AGENTHUB_ENGINE: "fake" };
  const run = startCli(["run"], env);
  const url = await runningUrl(run);
  const status = await cli(["status"], env);
  expect(status.code).toBe(0);
  expect(status.out).toContain(`running at http://127.0.0.1:${port} (version 1.2.3)`);
  expect(status.out).toContain("No agent is working");
  await fetch(`${url}/api/desktop/quit`, { method: "POST" });
  await run.code;
});

test("status says how to start a stopped Agent Hub", async () => {
  const status = await cli(["status"], { AGENTHUB_HOME: home, AGENTHUB_PORT: String(await freePort()) });
  expect(status.code).toBe(1);
  expect(status.out).toContain("agenthub start");
});

test("status says that Agent Hub starts while the lock is held and nothing answers yet", async () => {
  mkdirSync(join(home, "state"), { recursive: true });
  writeFileSync(join(home, "state", "instance.lock"), "4242\nthis-boot\nheartbeat\n");
  const status = await cli(
    ["status"],
    { AGENTHUB_HOME: home, AGENTHUB_PORT: String(await freePort()) },
    { bootId: "this-boot", isProcessAlive: () => true },
  );
  expect(status.code).toBe(0);
  expect(status.out).toContain("starting");
});

test("status speaks Spanish on a Spanish system", async () => {
  const status = await cli(["status"], {
    AGENTHUB_HOME: home,
    AGENTHUB_PORT: String(await freePort()),
    AGENTHUB_LANG: "es",
  });
  expect(status.out).toContain("no está en marcha");
});

test("status and port explain a bad AGENTHUB_PORT in plain words", async () => {
  for (const argv of [["status"], ["port"], ["port", "next"]]) {
    const result = await cli(argv, { AGENTHUB_HOME: home, AGENTHUB_PORT: "nope" });
    expect(result.code).toBe(2);
    expect(result.err).toContain("AGENTHUB_PORT must be a port number");
  }
});

test("the Agent Hub of another person on the port is not this one", async () => {
  const other = otherAgentHub();
  try {
    const status = await cli(["status"], { AGENTHUB_HOME: home, AGENTHUB_PORT: String(other.port) });
    expect(status.code).toBe(1);
    expect(status.out).toContain(`another program uses port ${String(other.port)}`);
    expect(status.out).not.toContain("9.9.9");
  } finally {
    await other.stop();
  }
});

test("status forgets a taken port once the other program closed it", async () => {
  const port = await freePort();
  mkdirSync(join(home, "state"), { recursive: true });
  writeFileSync(
    join(home, "state", "start-problem.json"),
    JSON.stringify({ kind: "port_taken", port, at: "2026-01-01T00:00:00.000Z" }),
  );
  const status = await cli(["status"], { AGENTHUB_HOME: home, AGENTHUB_PORT: String(port) });
  expect(status.out).toContain("not running. To start it");
});
