import { afterEach, expect, test } from "bun:test";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { demoSetup, marker } from "./demo-home.ts";

const made: string[] = [];
afterEach(() => {
  for (const dir of made.splice(0)) rmSync(dir, { recursive: true, force: true });
});

test("the demo drops inherited Agent Hub variables and runs the fake engine in a new home", () => {
  const setup = demoSetup({ AGENTHUB_HOME: "/real/home", AGENTHUB_PORT: "7460", PATH: "/bin" });
  made.push(setup.home);
  expect(setup.env["AGENTHUB_HOME"]).toBe(setup.home);
  expect(setup.home).not.toBe("/real/home");
  expect(setup.env["AGENTHUB_PORT"]).toBe("7461");
  expect(setup.env["AGENTHUB_ENGINE"]).toBe("fake");
  expect(setup.env["PATH"]).toBe("/bin");
  expect(existsSync(join(setup.home, marker))).toBe(true);
});

test("a given folder with data the demo did not make is refused", () => {
  const dir = mkdtempSync(join(tmpdir(), "agenthub-real-"));
  made.push(dir);
  writeFileSync(join(dir, "agents.json"), "{}");
  expect(() => demoSetup({ AGENTHUB_DEMO_HOME: dir })).toThrow("did not make");
});

test("a folder the demo made can be used again", () => {
  const first = demoSetup({
    AGENTHUB_DEMO_HOME: join(tmpdir(), `agenthub-demo-again-${String(Date.now())}`),
  });
  made.push(first.home);
  writeFileSync(join(first.home, "state.json"), "{}");
  expect(demoSetup({ AGENTHUB_DEMO_HOME: first.home }).home).toBe(first.home);
});
