import { expect, test } from "bun:test";
import type { Destination } from "../../../../../src/server/features/backups/destination.ts";
import { PlaceFailure } from "../../../../../src/server/features/backups/problems.ts";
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

test("a place with a problem is trying until its look ends, although nothing is copied yet", async () => {
  const look = Promise.withResolvers<undefined>();
  let looks = 0;
  const worker = new PlaceWorker({
    destination: {
      id: "disk",
      check: () => {
        looks += 1;
        return looks === 1 ? Promise.reject(new PlaceFailure("public")) : look.promise;
      },
      forget: () => undefined,
      copy: () => Promise.resolve(),
    },
    find: (id) => Promise.resolve({ id, name: "Clase" } as Agent),
    now: () => new Date(),
    onChange: () => undefined,
    onCopied: () => undefined,
    awayRetryMs: 60_000,
    retryMs: 60_000,
  });
  worker.mark(["clase"]);
  const rest = async (): Promise<void> => {
    while (worker.trying) await Bun.sleep(1);
  };
  await rest();
  expect(worker.problem).toBe("public");
  worker.mark(["clase"], true);
  await Bun.sleep(5);
  expect({ trying: worker.trying, copying: worker.copying, problem: worker.problem }).toEqual({
    trying: true,
    copying: null,
    problem: "public",
  });
  look.resolve(undefined);
  await rest();
  expect(worker.problem).toBeNull();
  await worker.end();
});
