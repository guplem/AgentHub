import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// The demo never touches a real data home. It drops every inherited AGENTHUB_* variable but
// AGENTHUB_DEMO_*, and runs in a new temporary folder, or in AGENTHUB_DEMO_HOME when that folder
// does not exist yet or was made by the demo (it holds the marker file).
export const marker = ".agenthub-demo-home";

export interface DemoSetup {
  readonly env: Record<string, string | undefined>;
  readonly home: string;
  readonly temporary: boolean;
}

export function demoSetup(inherited: Readonly<Record<string, string | undefined>>): DemoSetup {
  const given = inherited["AGENTHUB_DEMO_HOME"];
  let home: string;
  if (given !== undefined && given !== "") {
    if (existsSync(given) && !existsSync(join(given, marker))) {
      throw new Error(`${given} exists and the demo did not make it. Give a folder that does not exist yet.`);
    }
    mkdirSync(given, { recursive: true });
    home = given;
  } else {
    home = mkdtempSync(join(tmpdir(), "agenthub-demo-"));
  }
  writeFileSync(join(home, marker), "");
  const env: Record<string, string | undefined> = {};
  for (const [key, value] of Object.entries(inherited)) {
    if (!key.startsWith("AGENTHUB_") || key.startsWith("AGENTHUB_DEMO_")) env[key] = value;
  }
  env["AGENTHUB_HOME"] = home;
  env["AGENTHUB_PORT"] = inherited["AGENTHUB_DEMO_PORT"] ?? "7461";
  env["AGENTHUB_ENGINE"] = "fake";
  env["AGENTHUB_TAILSCALE"] = "fake";
  env["AGENTHUB_GITHUB"] = "fake";
  env["AGENTHUB_FAKE_DELAY_MS"] = inherited["AGENTHUB_DEMO_DELAY_MS"] ?? "40";
  return { env, home, temporary: given === undefined || given === "" };
}

const dayMs = 24 * 60 * 60 * 1000;

// A demo stopped by a hard kill (Windows has no signals) leaves its temporary home behind. Each
// start removes the homes whose marker is older than a day. A running demo touches its marker
// every hour (`keepMarkerFresh`), so its home is never removed.
export function removeOldDemoHomes(now: number = Date.now(), dir: string = tmpdir()): void {
  for (const name of readdirSync(dir)) {
    if (!name.startsWith("agenthub-demo-")) continue;
    const path = join(dir, name);
    try {
      const mark = join(path, marker);
      if (existsSync(mark) && now - statSync(mark).mtimeMs > dayMs) {
        rmSync(path, { recursive: true, force: true });
      }
    } catch {
      continue;
    }
  }
}

export function keepMarkerFresh(home: string): void {
  setInterval(
    () => {
      const now = new Date();
      utimesSync(join(home, marker), now, now);
    },
    60 * 60 * 1000,
  ).unref();
}
