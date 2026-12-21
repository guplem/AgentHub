import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  clearStartProblem,
  readStartProblem,
  writeStartProblem,
} from "../../../../src/server/platform/start-problem.ts";

let home = "";
beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "agenthub-problem-"));
});
afterEach(() => {
  rmSync(home, { recursive: true, force: true });
});

test("a written problem is read back, and gone after a clear", async () => {
  const file = join(home, "state", "start-problem.json");
  expect(readStartProblem(file)).toBeNull();
  const problem = { kind: "port_taken", port: 7460, at: "2026-12-21T10:00:00.000Z" } as const;
  await writeStartProblem(file, problem);
  expect(readStartProblem(file)).toEqual(problem);
  clearStartProblem(file);
  expect(readStartProblem(file)).toBeNull();
  clearStartProblem(file);
});

test("a broken problem file reads as none", () => {
  const file = join(home, "start-problem.json");
  writeFileSync(file, "nonsense");
  expect(readStartProblem(file)).toBeNull();
});
