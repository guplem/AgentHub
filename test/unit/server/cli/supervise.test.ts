import { expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { exitCodes } from "../../../../src/server/platform/exit-codes.ts";
import { cli } from "./harness.ts";

test("launchd never starts Agent Hub again and again with wrong settings", async () => {
  const home = mkdtempSync(join(tmpdir(), "agenthub-supervise-"));
  try {
    const wrong = { AGENTHUB_HOME: home, AGENTHUB_PORT: "no" };
    expect((await cli(["supervise"], wrong)).code).toBe(exitCodes.badConfig);
    // launchd starts a job again after every code but 0.
    expect((await cli(["supervise"], { ...wrong, AGENTHUB_LAUNCHD: "1" })).code).toBe(0);
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
});
