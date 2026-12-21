import { expect, test } from "bun:test";
import { join } from "node:path";
import { agenthubHome, agenthubPaths } from "../../../../src/server/state/paths.ts";

test("AGENTHUB_HOME wins on every system", () => {
  expect(agenthubHome({ AGENTHUB_HOME: "/data/hub" }, "linux", "/home/ana")).toBe("/data/hub");
  expect(agenthubHome({ AGENTHUB_HOME: "D:\\Hub" }, "win32", "C:\\Users\\ana")).toBe("D:\\Hub");
});

test("Windows uses the roaming application data folder", () => {
  expect(agenthubHome({ APPDATA: "C:\\Users\\ana\\AppData\\Roaming" }, "win32", "C:\\Users\\ana")).toBe(
    join("C:\\Users\\ana\\AppData\\Roaming", "AgentHub"),
  );
});

test("Windows without APPDATA falls back to the usual roaming folder", () => {
  expect(agenthubHome({}, "win32", "C:\\Users\\ana")).toBe(
    join("C:\\Users\\ana", "AppData", "Roaming", "AgentHub"),
  );
});

test("Linux uses the config folder, and honours XDG_CONFIG_HOME", () => {
  expect(agenthubHome({}, "linux", "/home/ana")).toBe(join("/home/ana", ".config", "agenthub"));
  expect(agenthubHome({ XDG_CONFIG_HOME: "/cfg" }, "linux", "/home/ana")).toBe(join("/cfg", "agenthub"));
});

test("an empty override counts as no override", () => {
  expect(agenthubHome({ AGENTHUB_HOME: "" }, "linux", "/home/ana")).toBe(
    join("/home/ana", ".config", "agenthub"),
  );
});

test("state files live in the state folder", () => {
  const paths = agenthubPaths("/hub");
  expect(paths.stateFile("settings")).toBe(join("/hub", "state", "settings.json"));
});

test("the lock, the port and the start problem live in the state folder", () => {
  const paths = agenthubPaths("/hub");
  expect(paths.lockFile).toBe(join("/hub", "state", "instance.lock"));
  expect(paths.portFile).toBe(join("/hub", "state", "port.json"));
  expect(paths.startProblemFile).toBe(join("/hub", "state", "start-problem.json"));
});
