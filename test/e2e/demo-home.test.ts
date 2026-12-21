import { afterEach, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { demoSetup, marker, removeOldDemoHomes } from "./demo-home.ts";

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

test("a given folder the demo did not make is refused, even an empty one", () => {
  const dir = mkdtempSync(join(tmpdir(), "agenthub-real-"));
  made.push(dir);
  expect(() => demoSetup({ AGENTHUB_DEMO_HOME: dir })).toThrow("did not make");
  writeFileSync(join(dir, "agents.json"), "{}");
  expect(() => demoSetup({ AGENTHUB_DEMO_HOME: dir })).toThrow("did not make");
});

test("old demo homes are removed, new ones and other folders are kept", () => {
  const dir = mkdtempSync(join(tmpdir(), "agenthub-tmp-"));
  made.push(dir);
  for (const name of ["agenthub-demo-old", "agenthub-demo-new", "agenthub-demo-nomarker"]) {
    mkdirSync(join(dir, name));
    if (name !== "agenthub-demo-nomarker") writeFileSync(join(dir, name, marker), "");
  }
  const old = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000);
  utimesSync(join(dir, "agenthub-demo-old", marker), old, old);
  utimesSync(join(dir, "agenthub-demo-new"), old, old);
  utimesSync(join(dir, "agenthub-demo-nomarker"), old, old);
  removeOldDemoHomes(Date.now(), dir);
  expect(readdirSync(dir).sort()).toEqual(["agenthub-demo-new", "agenthub-demo-nomarker"]);
});

test("a folder the demo made can be used again", () => {
  const first = demoSetup({
    AGENTHUB_DEMO_HOME: join(tmpdir(), `agenthub-demo-again-${String(Date.now())}`),
  });
  made.push(first.home);
  writeFileSync(join(first.home, "state.json"), "{}");
  expect(demoSetup({ AGENTHUB_DEMO_HOME: first.home }).home).toBe(first.home);
});
