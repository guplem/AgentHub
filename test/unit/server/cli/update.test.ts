import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { testPublicKey, writeRelease } from "../platform/release-fixture.ts";
import { cli } from "./harness.ts";
import { otherAgentHub } from "./other-agent-hub.ts";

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

test("an update leaves the Agent Hub of another person on the port alone", async () => {
  const other = otherAgentHub();
  try {
    const result = await cli(
      ["update"],
      { ...env(), AGENTHUB_PORT: String(other.port) },
      { self: ["bun", "src/server/main.ts"] },
    );
    expect(result.err).toContain("does not update itself");
    expect(other.asked.filter((call) => call.includes("/api/updates/"))).toEqual([]);
  } finally {
    await other.stop();
  }
});

test("a copy run from the source says it does not update itself", async () => {
  const result = await cli(["update"], env(), { self: ["bun", "src/server/main.ts"] });
  expect(result.err).toContain("does not update itself");
});

// The server goes away to start the new version, in the middle of the questions about the update.
test("an Agent Hub that goes away to start the new version is no failed update", async () => {
  const given = env();
  const port = Number(given["AGENTHUB_PORT"]);
  let version = "1.2.3";
  let away = false;
  const updates = {
    current: "1.2.3",
    unavailable: null,
    auto: true,
    phase: "installing",
    latest: "1.2.4",
    available: true,
    lastCheckAt: null,
    failingSince: null,
    failedAt: null,
  };
  const serve = (): Bun.Server<undefined> =>
    Bun.serve({
      hostname: "127.0.0.1",
      port,
      fetch: (request) => {
        if (new URL(request.url).pathname.startsWith("/api/updates/")) return Response.json(updates);
        return Response.json({
          app: "agenthub",
          version,
          port,
          activity: "idle",
          supervised: true,
          pid: 1,
          startedAt: "2026-01-01T00:00:00Z",
        });
      },
    });
  mkdirSync(join(root, "home", "state"), { recursive: true });
  writeFileSync(join(root, "home", "state", "instance.lock"), "1\nthis-boot\nheartbeat\n");
  let server = serve();
  const sleep = async (): Promise<void> => {
    if (away) {
      version = "1.2.4";
      server = serve();
    } else await server.stop(true);
    away = !away;
  };
  try {
    const result = await cli(["update"], given, {
      sleep,
      bootId: "this-boot",
      isProcessAlive: () => true,
    });
    expect(result.err).toBe("");
    expect(result.out).toContain("updated to 1.2.4");
    expect(result.code).toBe(0);
  } finally {
    await server.stop(true);
  }
});
