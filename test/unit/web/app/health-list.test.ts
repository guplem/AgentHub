import { expect, test } from "bun:test";
import type { HealthProblem } from "../../../../src/web/app/feature.ts";
import { brokenAreas, sameProblems } from "../../../../src/web/app/health-list.ts";

const catalogue = { en: {}, es: {}, ca: {} };
const problem = (id: string, area: HealthProblem["area"], name = "Claude"): HealthProblem => ({
  id,
  area,
  title: { catalogue, key: "title" },
  text: { catalogue, key: "text" },
  action: { catalogue, key: "action" },
  values: { name },
  to: "/settings",
});

test("two reports are the same when they say the same", () => {
  expect(sameProblems([problem("a", "ai")], [problem("a", "ai")])).toBe(true);
  expect(sameProblems([problem("a", "ai")], [problem("a", "ai", "ChatGPT")])).toBe(false);
  expect(sameProblems([problem("a", "ai")], [])).toBe(false);
});

test("each problem marks its area of the settings", () => {
  expect([...brokenAreas([problem("a", "ai"), problem("b", "ai"), problem("c", "backups")])]).toEqual([
    "ai",
    "backups",
  ]);
});
