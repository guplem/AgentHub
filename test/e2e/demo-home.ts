import { existsSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// The demo never touches a real data home. It drops every inherited AGENTHUB_* variable but
// AGENTHUB_DEMO_*, and runs in a new temporary folder, or in AGENTHUB_DEMO_HOME when that folder
// is empty or was made by the demo (it holds the marker file).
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
    if (existsSync(given) && readdirSync(given).length > 0 && !existsSync(join(given, marker))) {
      throw new Error(`${given} holds data that the demo did not make. Give an empty folder.`);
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
  env["AGENTHUB_FAKE_DELAY_MS"] = inherited["AGENTHUB_DEMO_DELAY_MS"] ?? "40";
  return { env, home, temporary: given === undefined || given === "" };
}
