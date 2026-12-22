import { expect, test } from "bun:test";
import { stopOrphan, type OrphanLook } from "../../../../src/server/cli/orphan.ts";

function look(parent: number, supervised = false): { given: OrphanLook; asked: string[] } {
  const asked: string[] = [];
  let runs = true;
  return {
    asked,
    given: {
      server: () => Promise.resolve(runs ? { pid: 40, supervised } : null),
      parentOf: () => Promise.resolve(parent),
      quit: () => {
        asked.push("quit");
        runs = false;
        return Promise.resolve();
      },
      sleep: () => Promise.resolve(),
    },
  };
}

test("a server that lost its supervisor stops, so that the new supervisor can run one", async () => {
  const lost = look(1);
  expect(await stopOrphan(lost.given)).toBe(true);
  expect(lost.asked).toEqual(["quit"]);
});

test("a server that a person runs in a Terminal, or that has its supervisor, goes on", async () => {
  const terminal = look(812);
  const good = look(1, true);
  expect(await stopOrphan(terminal.given)).toBe(false);
  expect(await stopOrphan(good.given)).toBe(false);
  expect([...terminal.asked, ...good.asked]).toEqual([]);
});
