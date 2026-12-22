import { expect, test } from "bun:test";
import type { EngineInfo, LoginOption } from "../../../../../src/shared/engine-setup.ts";
import {
  engineKeys,
  extraDetail,
  listed,
  loginChoices,
  partOf,
  optionKeys,
  optionNote,
  problemKeys,
  sorted,
  stateKey,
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

test("a row says what an AI still needs on this computer", () => {
  const signedOut = { ...ready, status: { ...ready.status, loggedIn: false } };
  expect(stateKey({ ...ready, available: false }, null)).toBe("soon");
  expect(stateKey(ready, null)).toBe("ready");
  expect(stateKey(ready, "claude-code")).toBe("inUse");
  expect(stateKey(signedOut, "claude-code")).toBe("needsLogin");
  expect(stateKey({ ...ready, status: { installed: false, loggedIn: false, version: null } }, null)).toBe(
    "needsSetup",
  );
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

test("the account that most people have comes first, the rest is behind one line", () => {
  const option = (id: string): LoginOption => ({ id, label: id, needs: "account" });
  const ids = (list: readonly LoginOption[]): string[] => list.map((each) => each.id);
  const claude = loginChoices("claude-code", [option("subscription"), option("console")]);
  expect([ids(claude.first), ids(claude.more)]).toEqual([["subscription"], ["console"]]);
  const pi = loginChoices("pi", [option("openrouter:api_key"), option("github-copilot:oauth")]);
  expect([ids(pi.first), ids(pi.more)]).toEqual([["openrouter:api_key"], ["github-copilot:oauth"]]);
  // A second question of the program, or a list with none of the usual ones, shows whole.
  expect(ids(loginChoices("pi", [option("work"), option("home")]).first)).toEqual(["work", "home"]);
  expect(loginChoices("codex", [option("a")]).more).toEqual([]);
});

test("an answer to a later question of the program is not called an account", () => {
  const option = (id: string): LoginOption => ({ id, label: id, needs: "account" });
  expect(optionNote("pi", option("github-copilot:oauth"))).toBe("withAccount");
  expect(optionNote("pi", option("mistral:api_key"))).toBe("withKey");
  expect(optionNote("pi", option("Europe"))).toBeNull();
});

test("the words of the program show only when they add something", () => {
  expect(extraDetail("The login took too long.", undefined)).toBeNull();
  expect(extraDetail("The login took too long.", " the login took too long")).toBeNull();
  expect(extraDetail("Something went wrong.", "exit code 3\n")).toBe("exit code 3");
});

test("Pi waits behind More options, unless the agents use it", () => {
  const pi: EngineInfo = { ...ready, name: "pi" };
  const names = (list: readonly EngineInfo[]): string[] => list.map((info) => info.name);
  const other = listed([ready, pi], "claude-code");
  expect([names(other.first), names(other.more)]).toEqual([["claude-code"], ["pi"]]);
  expect(names(listed([ready, pi], "pi").first)).toEqual(["claude-code", "pi"]);
});
