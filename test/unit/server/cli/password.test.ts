import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { command } from "../../../../src/server/cli/commands/password.ts";
import { profilesStore } from "../../../../src/server/profiles/store.ts";
import { agenthubPaths } from "../../../../src/server/state/paths.ts";

let home = "";
beforeEach(async () => {
  home = await mkdtemp(join(tmpdir(), "agenthub-password-"));
});
afterEach(() => rm(home, { recursive: true, force: true }));

async function run(...argv: string[]): Promise<{ code: number; text: string }> {
  let text = "";
  const write = (part: string): void => {
    text += part;
  };
  const context = { argv, env: { AGENTHUB_HOME: home, AGENTHUB_LANG: "en" }, out: write, err: write };
  return { code: await command.run(context as never), text };
}

test("takes the password of one profile away, by its name", async () => {
  const store = profilesStore(agenthubPaths(home));
  expect((await run()).text).toContain("No profile has a password");
  const ana = { id: "a1", name: "Ana María", color: "red", password: "x", port: 7461, folder: "A" } as const;
  await store.write({ main: { name: "Luis", color: "blue", password: "y" }, others: [ana] });
  const listed = await run();
  expect(listed.text).toContain("Luis, Ana María");
  expect(listed.code).not.toBe(0);
  expect((await run("remove", "ana", "maría")).code).toBe(0);
  const { main, others } = await store.read();
  expect([main.password, others[0]?.password]).toEqual(["y", null]);
});
