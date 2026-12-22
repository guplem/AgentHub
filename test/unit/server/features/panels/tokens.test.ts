import { expect, test } from "bun:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { markOf, panelReads } from "../../../../../src/server/features/panels/reads.ts";
import { panelLifeMs, panelTokens } from "../../../../../src/server/features/panels/tokens.ts";

const fields = {
  agentId: "a",
  theme: "light",
  scale: "large",
  reads: panelReads(),
  revoked: () => false,
} as const;

test("a token ends by itself unless the page renews it, and no two are the same", () => {
  let now = 0;
  const tokens = panelTokens(() => now);
  const first = tokens.open(fields).token;
  const second = tokens.open(fields).token;
  expect(first).not.toBe(second);
  now = panelLifeMs - 1;
  expect(tokens.renew(first)).toBe(true);
  now += 1;
  expect(tokens.get(second)).toBeNull();
  expect(tokens.get(first)?.agentId).toBe("a");
  now += panelLifeMs;
  expect(tokens.renew(first)).toBe(false);
  expect(tokens.list()).toEqual([]);
});

test("many open panels never fill the memory: the oldest ends", () => {
  const tokens = panelTokens(() => 0);
  const all = Array.from({ length: 205 }, () => tokens.open(fields).token);
  expect(tokens.list().length).toBe(200);
  expect(tokens.get(all[0] ?? "")).toBeNull();
  expect(tokens.get(all[204] ?? "")).not.toBeNull();
});

test("a file that is still being written counts only once it stays the same", async () => {
  const folder = await mkdtemp(join(tmpdir(), "agenthub-reads-"));
  const file = join(folder, "data.json");
  const reads = panelReads();
  const look = (): Promise<boolean> => reads.changed(() => markOf(file));
  reads.add("data.json", "none");
  expect(await look()).toBe(false);
  await writeFile(file, "[");
  expect(await look()).toBe(false);
  await writeFile(file, "[1, 2]");
  expect(await look()).toBe(false);
  expect(await look()).toBe(true);
  expect(await look()).toBe(false);
  await rm(folder, { recursive: true, force: true });
});
