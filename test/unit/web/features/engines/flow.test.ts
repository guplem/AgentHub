import { expect, test } from "bun:test";
import type { EngineInfo } from "../../../../../src/shared/engine-setup.ts";
import {
  engineKeys,
  partOf,
  optionKeys,
  problemKeys,
  sorted,
  withEngine,
} from "../../../../../src/web/features/engines/flow.ts";
import { messages } from "../../../../../src/web/features/engines/messages.ts";

const ready: EngineInfo = {
  name: "claude-code",
  available: true,
  status: { installed: true, loggedIn: true, version: "1.0.0" },
  install: { phase: "idle", percent: null },
  login: { step: "idle" },
};

test("each engine needs the next part of its setup", () => {
  expect(partOf({ ...ready, available: false })).toBe("unavailable");
  expect(partOf({ ...ready, status: { installed: false, loggedIn: false, version: null } })).toBe("install");
  expect(partOf({ ...ready, install: { phase: "downloading", percent: 40 } })).toBe("install");
  expect(partOf({ ...ready, status: { ...ready.status, loggedIn: false } })).toBe("login");
  expect(partOf({ ...ready, login: { step: "waiting" } })).toBe("login");
  expect(partOf({ ...ready, login: { step: "done" } })).toBe("check");
  expect(partOf(ready)).toBe("check");
});

test("a changed engine replaces its old state; the cards keep their order", () => {
  const pi: EngineInfo = { ...ready, name: "pi" };
  const list = withEngine([pi, ready], { ...ready, status: { ...ready.status, loggedIn: false } });
  expect(list.find((item) => item.name === "claude-code")?.status.loggedIn).toBe(false);
  expect(sorted(list).map((item) => item.name)).toEqual(["claude-code", "pi"]);
});

test("every engine and every problem has its text", () => {
  const keys = new Set(Object.keys(messages.en));
  for (const entry of Object.values(engineKeys)) {
    expect(keys.has(entry.name)).toBe(true);
    expect(keys.has(entry.need)).toBe(true);
  }
  for (const key of Object.values(problemKeys)) expect(keys.has(key)).toBe(true);
  for (const options of Object.values(optionKeys)) {
    for (const words of Object.values(options)) {
      expect(keys.has(words?.name ?? "")).toBe(true);
      expect(keys.has(words?.note ?? "")).toBe(true);
    }
  }
});
