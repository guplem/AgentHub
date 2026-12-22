import { expect, test } from "bun:test";
import type { EngineName } from "../../../../../src/shared/engine-port.ts";
import type { EngineInfo } from "../../../../../src/shared/engine-setup.ts";
import { isReady } from "../../../../../src/web/features/engines/health.ts";
import {
  aiQuestion,
  isInstalled,
  type AiQuestion,
} from "../../../../../src/web/features/setup/ai-question.ts";

const engine = (name: EngineName, now: "ready" | "installed" | "missing"): EngineInfo => ({
  name,
  available: true,
  status: { installed: now !== "missing", loggedIn: now === "ready", version: null },
  install: { phase: "idle", percent: null },
  login: { step: "idle" },
});
const computer = (ready: readonly EngineName[]): EngineInfo[] =>
  (["claude-code", "codex", "antigravity", "pi"] as const).map((name) =>
    engine(name, ready.includes(name) ? "ready" : "missing"),
  );
const names = (question: AiQuestion): unknown =>
  question.ask === "use"
    ? question.engine.name
    : [question.first.map(({ name }) => name), question.more.map(({ name }) => name)];

test("one AI that is ready is the one to use", () => {
  const question = aiQuestion(computer(["claude-code"]), isReady, false);
  expect([question.ask, names(question)]).toEqual(["use", "claude-code"]);
});

test("several that are ready are the only ones to choose from", () => {
  const question = aiQuestion(computer(["claude-code", "codex"]), isReady, false);
  expect([question.ask, names(question)]).toEqual(["which", [["claude-code", "codex"], []]]);
});

test("with none ready, the known ones come first and Pi waits behind a line", () => {
  const list = [engine("claude-code", "installed"), ...computer([]).slice(1)];
  const question = aiQuestion(list, isReady, false);
  expect([question.ask, names(question)]).toEqual([
    "known",
    [["claude-code", "codex", "antigravity"], ["pi"]],
  ]);
});

test("a person who wants another one sees them all, also the ones that are ready", () => {
  const question = aiQuestion(computer(["claude-code"]), isReady, true);
  expect([question.ask, names(question)]).toEqual([
    "other",
    [["claude-code", "codex", "antigravity"], ["pi"]],
  ]);
});

test("an AI that this computer cannot use is no choice", () => {
  const list = computer([]).map((info) => (info.name === "codex" ? { ...info, available: false } : info));
  expect(names(aiQuestion(list, isReady, false))).toEqual([["claude-code", "antigravity"], ["pi"]]);
});

test("Antigravity keeps its own name once it is on the computer", () => {
  expect(isInstalled(computer([]), "antigravity")).toBe(false);
  expect(isInstalled([engine("antigravity", "installed")], "antigravity")).toBe(true);
});
