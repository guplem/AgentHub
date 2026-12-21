// `agenthub start` and `port next` wake a supervisor that parks after a taken port, also when it
// parks only after the command began to wait.
import { afterEach, beforeEach, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { markParked } from "../../../../src/server/platform/supervisor-request.ts";
import { writeStartProblem } from "../../../../src/server/platform/start-problem.ts";
import { startCli } from "./harness.ts";

let home = "";
beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "agenthub-wake-"));
});
afterEach(() => {
  rmSync(home, { recursive: true, force: true });
});

test("a supervisor that parks late still gets one restart request", async () => {
  const state = join(home, "state");
  mkdirSync(state, { recursive: true });
  // A live supervisor of this boot holds its lock; no server runs.
  writeFileSync(join(state, "supervisor.lock"), `${String(process.pid)}\n\nheartbeat\n`);
  const probe = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: () => new Response("") });
  const port = String(probe.port);
  await probe.stop(true);
  const run = startCli(["start"], { AGENTHUB_HOME: home, AGENTHUB_PORT: port }, { bootId: null });
  await Bun.sleep(400);
  const requests = join(state, "supervisor");
  expect(existsSync(requests) ? readdirSync(requests).filter((name) => name.endsWith(".json")) : []).toEqual(
    [],
  );
  markParked(requests, true);
  for (
    let waited = 0;
    readdirSync(requests).filter((name) => name.endsWith(".json")).length === 0;
    waited += 50
  ) {
    if (waited > 5_000) throw new Error("no restart request came");
    await Bun.sleep(50);
  }
  // End the start: the woken server finds the port taken again.
  await writeStartProblem(join(state, "start-problem.json"), {
    kind: "port_taken",
    port: Number(port),
    at: new Date(Date.now() + 60_000).toISOString(),
  });
  expect(await run.code).toBe(5);
  expect(readdirSync(requests).filter((name) => name.endsWith(".json"))).toHaveLength(1);
});
