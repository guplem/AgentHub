import { expect, test } from "bun:test";
import type { EngineName } from "../../../../../src/shared/engine-port.ts";
import type { EngineInfo } from "../../../../../src/shared/engine-setup.ts";
import { engineOfRoute, engineProblems } from "../../../../../src/web/features/engines/health.ts";

const engine = (name: EngineName, installed: boolean, loggedIn: boolean): EngineInfo => ({
  name,
  available: true,
  status: { installed, loggedIn, version: null },
  install: { phase: "idle", percent: null },
  login: { step: "idle" },
});

test("with no AI chosen, one that is ready is enough", () => {
  expect(engineProblems([engine("codex", true, true)], null, [])).toEqual([]);
  const none = engineProblems([engine("codex", true, false)], null, []);
  expect(none.map((problem) => problem.to)).toEqual(["/settings/engines"]);
});

test("the AI of all agents, and the one of a single agent, must be ready", () => {
  const list = [
    engine("claude-code", true, false),
    engine("codex", false, false),
    engine("pi", false, false),
  ];
  const problems = engineProblems(list, "claude-code", ["codex"]);
  expect(problems.map(({ to, title }) => [to, title.key])).toEqual([
    ["/settings/engines/claude-code", "healthLogin"],
    ["/settings/engines/codex", "healthMissing"],
  ]);
});

test("the address can name one AI", () => {
  expect(engineOfRoute("/codex")).toBe("codex");
  expect(engineOfRoute("/")).toBeNull();
  expect(engineOfRoute("/toString")).toBeNull();
});
