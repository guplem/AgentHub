import { rename } from "node:fs/promises";
import type { z } from "zod";
import { readJsonTolerant, writeFileAtomic } from "./files.ts";

export interface JsonStore<T> {
  read(): Promise<T>;
  write(value: T): Promise<void>;
  update(change: (current: T) => T | Promise<T>): Promise<T>;
}

// One JSON file checked by a schema. Writes are atomic, and reads, writes and updates run one after another.
// A file that no longer fits the schema is renamed aside, so the app starts again instead of crashing.
export function jsonStore<T>(file: string, schema: z.ZodType<T>, initial: () => T): JsonStore<T> {
  let queue: Promise<unknown> = Promise.resolve();

  const readNow = async (): Promise<T> => {
    const found = await readJsonTolerant(file);
    if (!found.ok && found.reason === "missing") return initial();
    const parsed = found.ok ? schema.safeParse(found.value) : null;
    if (parsed?.success === true) return parsed.data;
    const aside = `${file}.corrupt-${new Date().toISOString().replaceAll(":", "-")}-${crypto.randomUUID().slice(0, 8)}`;
    await rename(file, aside).catch((error: unknown) => {
      // Another process set it aside first.
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    });
    return initial();
  };

  const save = async (value: T): Promise<void> => {
    await writeFileAtomic(file, `${JSON.stringify(schema.parse(value), null, 2)}\n`);
  };

  const enqueue = <R>(work: () => Promise<R>): Promise<R> => {
    const next = queue.then(work);
    queue = next.catch(() => undefined);
    return next;
  };

  return {
    // Reads wait in the same queue as writes, so a read that sets a broken file aside never moves a
    // file that a write saved in between.
    read: () => enqueue(readNow),
    write: (value) => enqueue(() => save(value)),
    update: (change) =>
      enqueue(async () => {
        const changed = await change(await readNow());
        await save(changed);
        return changed;
      }),
  };
}
