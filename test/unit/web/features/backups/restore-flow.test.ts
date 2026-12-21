import { expect, test } from "bun:test";
import type { Agent } from "../../../../../src/shared/agents.ts";
import type { FoundAgent } from "../../../../../src/shared/backups.ts";
import {
  dayText,
  goBack,
  matchingAgent,
  noChoices,
  restoreBody,
  stepOf,
} from "../../../../../src/web/features/backups/restore-flow.ts";

const source = { kind: "folder", path: "/disk" } as const;
const found: FoundAgent = {
  key: "Clase",
  agentId: "1",
  name: "Clase",
  color: "blue",
  icon: "bot",
  copiedAt: "2026-12-21T11:00:00.000Z",
  days: ["2026-12-20"],
};

test("asks one question at a time, and goes back one at a time", () => {
  expect(stepOf(noChoices)).toEqual({ step: "where", number: 1 });
  const all = { source, agent: found, day: null };
  expect(stepOf(all)).toEqual({ step: "to", number: 4 });
  const copy = goBack(all);
  expect(stepOf(copy).step).toBe("copy");
  const agent = goBack(copy);
  expect(stepOf(agent).step).toBe("agent");
  expect(stepOf(goBack(agent)).step).toBe("where");
});

test("a restore needs every choice", () => {
  const to = { kind: "over", agentId: "1" } as const;
  expect(restoreBody({ source, agent: found, day: undefined }, to)).toBeNull();
  expect(restoreBody({ source, agent: found, day: null }, to)).toEqual({
    source,
    key: "Clase",
    day: null,
    to,
  });
});

test("finds the agent that a copy belongs to", () => {
  const agent = (id: string, name: string): Agent => ({
    id,
    name,
    folder: "/a",
    color: "blue",
    icon: "bot",
    engine: null,
    trust: "ask",
    backup: true,
    createdAt: "",
  });
  expect(matchingAgent(found, [agent("2", "Clase"), agent("1", "Renamed")])?.id).toBe("1");
  expect(matchingAgent(found, [agent("2", "clase")])?.id).toBe("2");
  expect(matchingAgent(found, [agent("2", "Clase"), agent("3", "Clase")])).toBeNull();
  expect(matchingAgent(found, [])).toBeNull();
});

test("names a day as people do", () => {
  const now = new Date(2026, 11, 21, 9);
  const words = { today: "today", yesterday: "yesterday" };
  expect(dayText("2026-12-21", now, "en", words)).toBe("today");
  expect(dayText("2026-12-20", now, "en", words)).toBe("yesterday");
  expect(dayText("2026-12-14", now, "es", words)).toContain("14 de diciembre");
  expect(dayText("2025-12-14", now, "en", words)).toContain("2025");
});
