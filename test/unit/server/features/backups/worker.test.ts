import { expect, test } from "bun:test";
import type { Destination } from "../../../../../src/server/features/backups/destination.ts";
import { PlaceWorker } from "../../../../../src/server/features/backups/worker.ts";
import type { Agent } from "../../../../../src/shared/agents.ts";

test("a copy that left an old file comes back for it, and then rests", async () => {
  let copies = 0;
  const destination: Destination = {
    id: "disk",
    check: () => Promise.resolve(),
    forget: () => undefined,
    copy: ({ onCurrent }) => {
      copies += 1;
      onCurrent([], copies === 1);
      return Promise.resolve();
    },
  };
  const worker = new PlaceWorker({
    destination,
    find: (id) => Promise.resolve({ id, name: "Clase" } as Agent),
    now: () => new Date(),
    onChange: () => undefined,
    onCopied: () => undefined,
    awayRetryMs: 5,
    retryMs: 5,
  });
  worker.mark(["clase"]);
  for (let tries = 0; tries < 200 && copies < 2; tries += 1) await Bun.sleep(5);
  await Bun.sleep(30);
  await worker.end();
  expect(copies).toBe(2);
});
