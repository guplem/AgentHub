import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { testPublicKey, writeRelease } from "../platform/release-fixture.ts";
import { cli } from "./harness.ts";

let root = "";
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "agenthub-updatecmd-"));
});
afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

// A tiny program that answers `version` like Agent Hub does.
const program = (version: string): string => `#!/bin/sh\necho ${version}\n`;

function env(): Record<string, string> {
  const probe = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: () => new Response("") });
  const port = String(probe.port);
  void probe.stop(true);
  return {
    AGENTHUB_HOME: join(root, "home"),
    AGENTHUB_PORT: port,
    AGENTHUB_RELEASE_DIR: join(root, "release"),
    AGENTHUB_RELEASE_PUBLIC_KEY: testPublicKey,
  };
}

describe.if(process.platform !== "win32")("agenthub update with Agent Hub stopped", () => {
  test("replaces the program with a newer signed release, and says so", async () => {
    mkdirSync(join(root, "bin"));
    const path = join(root, "bin", "agenthub");
    writeFileSync(path, program("1.2.3"));
    chmodSync(path, 0o755);
    writeRelease(join(root, "release"), "1.2.4", { [`agenthub-linux-${process.arch}`]: program("1.2.4") });
    const result = await cli(["update"], env(), { self: [path], platform: "linux" });
    expect(result.out).toContain("updated to 1.2.4");
    expect(readFileSync(path, "utf8")).toBe(program("1.2.4"));
  });

  test("says when it is the newest version", async () => {
    mkdirSync(join(root, "bin"));
    const path = join(root, "bin", "agenthub");
    writeFileSync(path, program("1.2.3"));
    writeRelease(join(root, "release"), "1.2.3", { [`agenthub-linux-${process.arch}`]: program("1.2.3") });
    const result = await cli(["update"], env(), { self: [path], platform: "linux" });
    expect(result.out).toContain("1.2.3 is the newest version");
  });
});

test("a copy run from the source says it does not update itself", async () => {
  const result = await cli(["update"], env(), { self: ["bun", "src/server/main.ts"] });
  expect(result.err).toContain("does not update itself");
});
