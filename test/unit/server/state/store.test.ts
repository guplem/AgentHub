import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import { readJsonTolerant, writeFileAtomic } from "../../../../src/server/state/files.ts";
import { jsonStore } from "../../../../src/server/state/store.ts";

let dir = "";
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "agenthub-store-"));
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

const Counter = z.object({ count: z.number() });

test("writeFileAtomic creates the folder and leaves no temporary file", async () => {
  const file = join(dir, "a", "b.json");
  await writeFileAtomic(file, "{}");
  expect(await readFile(file, "utf8")).toBe("{}");
  expect(await readdir(join(dir, "a"))).toEqual(["b.json"]);
});

test("readJsonTolerant tells a missing file from a broken one", async () => {
  expect(await readJsonTolerant(join(dir, "none.json"))).toEqual({ ok: false, reason: "missing" });
  await writeFile(join(dir, "bad.json"), "{");
  expect(await readJsonTolerant(join(dir, "bad.json"))).toEqual({ ok: false, reason: "invalid" });
  await writeFile(join(dir, "good.json"), '{"a":1}');
  expect(await readJsonTolerant(join(dir, "good.json"))).toEqual({ ok: true, value: { a: 1 } });
});

test("a store gives its initial value before the first write", async () => {
  const store = jsonStore(join(dir, "c.json"), Counter, () => ({ count: 0 }));
  expect(await store.read()).toEqual({ count: 0 });
});

test("a store keeps what it wrote", async () => {
  const store = jsonStore(join(dir, "c.json"), Counter, () => ({ count: 0 }));
  await store.write({ count: 3 });
  expect(await jsonStore(join(dir, "c.json"), Counter, () => ({ count: 0 })).read()).toEqual({ count: 3 });
});

test("updates run one after another", async () => {
  const store = jsonStore(join(dir, "c.json"), Counter, () => ({ count: 0 }));
  await Promise.all(
    Array.from({ length: 20 }, () => store.update((current) => ({ count: current.count + 1 }))),
  );
  expect(await store.read()).toEqual({ count: 20 });
});

test("a broken file is set aside and the store starts again", async () => {
  await writeFile(join(dir, "c.json"), "not json");
  const store = jsonStore(join(dir, "c.json"), Counter, () => ({ count: 0 }));
  expect(await store.read()).toEqual({ count: 0 });
  const names = await readdir(dir);
  expect(names.some((name) => name.startsWith("c.json.corrupt-"))).toBe(true);
});

test("a write that breaks the schema is refused", async () => {
  const store = jsonStore(join(dir, "c.json"), Counter, () => ({ count: 0 }));
  const failure = await store.write({ count: "x" } as unknown as { count: number }).then(
    () => null,
    (error: unknown) => error,
  );
  expect(failure).toBeInstanceOf(Error);
});

test("a file that cannot be read is an error, never an empty store", async () => {
  const file = join(dir, "folder.json");
  await mkdir(file);
  const store = jsonStore(file, Counter, () => ({ count: 0 }));
  const failure = await store.read().then(
    () => null,
    (error: unknown) => error,
  );
  expect(failure).toBeInstanceOf(Error);
});

test("two reads of a broken file both start again", async () => {
  await writeFile(join(dir, "c.json"), "not json");
  const store = jsonStore(join(dir, "c.json"), Counter, () => ({ count: 0 }));
  expect(await Promise.all([store.read(), store.read()])).toEqual([{ count: 0 }, { count: 0 }]);
});

test("a write queued between two reads of a broken file is kept", async () => {
  await writeFile(join(dir, "c.json"), "not json");
  const store = jsonStore(join(dir, "c.json"), Counter, () => ({ count: 0 }));
  await Promise.all([store.read(), store.write({ count: 7 }), store.read()]);
  expect(await store.read()).toEqual({ count: 7 });
});
