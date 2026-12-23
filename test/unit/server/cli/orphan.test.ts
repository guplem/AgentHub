import { expect, test } from "bun:test";
import { stopOrphan, type OrphanLook } from "../../../../src/server/cli/orphan.ts";

function look(parent: number, supervised = false, holder = 40): { given: OrphanLook; asked: string[] } {
  const asked: string[] = [];
  let runs = true;
  return {
    asked,
    given: {
      server: () => Promise.resolve(runs ? { pid: 40, supervised } : null),
      holder: () => (runs ? holder : null),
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

test("the wait lasts until the old server lets go of the home, which is after its page ends", async () => {
  const lost = look(1);
  let left = 3;
  let waited = 0;
  const given: OrphanLook = {
    ...lost.given,
    holder: () => (left > 0 ? 40 : null),
    sleep: () => {
      waited += 1;
      left -= 1;
      return Promise.resolve();
    },
  };
  expect(await stopOrphan(given)).toBe(true);
  expect(waited).toBe(3);
});

test("a server that a person runs in a Terminal, or that has its supervisor, goes on", async () => {
  const terminal = look(812);
  const good = look(1, true);
  expect(await stopOrphan(terminal.given)).toBe(false);
  expect(await stopOrphan(good.given)).toBe(false);
  expect([...terminal.asked, ...good.asked]).toEqual([]);
});

test("the Agent Hub of another person on the same port goes on", async () => {
  const other = look(1, false, 77);
  expect(await stopOrphan(other.given)).toBe(false);
  expect(other.asked).toEqual([]);
});
