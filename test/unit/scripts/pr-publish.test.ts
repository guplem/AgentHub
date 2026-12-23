import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { publishPictures, type NewPicture } from "../../../scripts/lib/pr-publish.ts";

// A real repository on this disk stands for the one of GitHub.
let remote = "";
let bodies = new Map<number, string>();
beforeEach(async () => {
  remote = await mkdtemp(join(tmpdir(), "agenthub-captures-"));
  git("init", "--quiet", "--bare");
  bodies = new Map([
    [1, "First.\n\n🤖 Generated with X"],
    [2, "Second."],
  ]);
});
afterEach(() => rm(remote, { recursive: true, force: true }));

function git(...args: string[]): string {
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith("GIT_")));
  return Bun.spawnSync(["git", "-C", remote, ...args], { env })
    .stdout.toString()
    .trim();
}
const files = (): string[] => git("ls-tree", "-r", "--name-only", "captures").split("\n").filter(Boolean);
const bytes = (text: string): Uint8Array => new TextEncoder().encode(text);

const publish = (number: number, pictures: readonly NewPicture[]): ReturnType<typeof publishPictures> =>
  publishPictures({
    remote,
    page: "https://github.com/o/r",
    number,
    pictures,
    author: { name: "Ana", email: "ana@example.com" },
    description: {
      read: () => Promise.resolve(bodies.get(number) ?? null),
      write: (body) => Promise.resolve(void bodies.set(number, body)),
    },
  });

test("a run shows the pairs that changed, and a second run replaces them", async () => {
  const run = (home: string): ReturnType<typeof publishPictures> =>
    publish(1, [
      { caption: "home, phone, light", now: bytes(home), before: bytes("old home") },
      { caption: "chat, phone, light", now: bytes("chat"), before: bytes("chat") },
      { caption: "new, phone, light", now: bytes("new"), before: null },
    ]);
  expect(await run("one")).toEqual({
    shown: ["home, phone, light", "new, phone, light"],
    same: ["chat, phone, light"],
  });
  const first = bodies.get(1)!;
  expect(first).toStartWith("First.");
  expect(first).toEndWith("🤖 Generated with X");
  expect(first.match(/!\[/g)).toHaveLength(3);
  expect(first).not.toContain("chat");
  expect(files()).toHaveLength(4);
  // Each address leads to a file of that commit, with the bytes of the picture.
  const [, commit, path] = /blob\/(\w+)\/(\S+)\?raw=true\) \|\n/.exec(first)!;
  expect(git("show", `${commit!}:${path!}`)).toBe("one");
  await run("two");
  // The old picture is gone from the branch, and the description has the same shape.
  expect(files()).toHaveLength(4);
  expect(bodies.get(1)).not.toBe(first);
  expect(bodies.get(1)!.match(/!\[/g)).toHaveLength(3);
  // The pictures of an earlier commit stay, so an old description never breaks.
  expect(git("show", `${commit!}:${path!}`)).toBe("one");
  expect(bodies.get(2)).toBe("Second.");
});

test("agents at the same moment all keep their pictures", async () => {
  const numbers = [1, 2, 3, 4];
  for (const number of numbers) bodies.set(number, "Text.");
  await Promise.all(
    numbers.map((number) =>
      publish(number, [{ caption: "home", now: bytes(`picture ${String(number)}`), before: null }]),
    ),
  );
  expect(git("rev-list", "--count", "captures")).toBe("4");
  for (const number of numbers) {
    expect(files().filter((name) => name.startsWith(`pr-${String(number)}/`))).toHaveLength(2);
    expect(bodies.get(number)).toContain(`pr-${String(number)}/`);
  }
}, 30_000);

test("a pull request that does not exist is an error, and nothing is written", async () => {
  const failed: unknown = await publish(9, []).catch((error: unknown) => error);
  expect(String(failed)).toContain("There is no pull request 9.");
  expect(git("branch", "--list")).toBe("");
});
