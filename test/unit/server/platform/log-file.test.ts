import { afterEach, beforeEach, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openLogFile } from "../../../../src/server/platform/log-file.ts";

let home = "";
beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), "agenthub-log-"));
});
afterEach(() => {
  rmSync(home, { recursive: true, force: true });
});

test("writes lines with the time, and rolls a big file over before a start", () => {
  const path = join(home, "logs", "agenthub.log");
  const log = openLogFile(path, () => new Date("2026-12-21T10:00:00.000Z"));
  log.line("hello");
  expect(readFileSync(path, "utf8")).toBe("2026-12-21T10:00:00.000Z hello\n");
  writeFileSync(path, "x".repeat(6 * 1024 * 1024));
  log.fd();
  expect(existsSync(`${path}.1`)).toBe(true);
  log.line("after");
  log.close();
  log.line("ignored");
  expect(readFileSync(path, "utf8")).toBe("2026-12-21T10:00:00.000Z after\n");
});
