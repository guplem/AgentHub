// `bun run pr-pictures <pull request> <pictures> [--before <pictures>]`: shows the pictures of a change
// in the description of its pull request. Each one is a folder that `bun run capture --out` wrote, or
// a single file. A picture of both folders shows as "before" and "after"; one that looks the same is
// left out. Run it again after a change: the same picture takes the place of the old one.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { basename, join } from "node:path";
import { parseArgs } from "node:util";
import { z } from "zod";
import { captionOf } from "./lib/pr-gallery.ts";
import { publishPictures } from "./lib/pr-publish.ts";

const repository = "guplem/AgentHub";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { before: { type: "string" } },
});
const [number = "", after = ""] = positionals;
if (!/^\d+$/.test(number) || after === "" || positionals.length !== 2) {
  console.error("Usage: bun run pr-pictures <pull request> <folder or file> [--before <folder or file>]");
  process.exit(2);
}
for (const path of [after, values.before]) {
  if (path === undefined || existsSync(path)) continue;
  console.error(`${path} does not exist.`);
  process.exit(2);
}

const isFolder = (path: string): boolean => statSync(path).isDirectory();
const files = isFolder(after)
  ? readdirSync(after)
      .filter((name) => name.endsWith(".png"))
      .sort()
      .map((name) => join(after, name))
  : [after];
const beforeOf = (file: string): Uint8Array | null => {
  if (values.before === undefined) return null;
  const path = isFolder(values.before) ? join(values.before, basename(file)) : values.before;
  return existsSync(path) ? readFileSync(path) : null;
};
if (files.length === 0 || files.some((file) => !file.endsWith(".png"))) {
  console.error(`${after} holds no picture. A picture is a .png file.`);
  process.exit(2);
}

async function run(
  command: readonly string[],
  input?: string,
): Promise<{ out: string; err: string; code: number }> {
  const child = Bun.spawn([...command], {
    stdin: input === undefined ? "ignore" : Buffer.from(input),
    stdout: "pipe",
    stderr: "pipe",
  });
  const [out, err, code] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  return { out: out.trim(), err: err.trim(), code };
}

// `gh` knows the login, on a computer and in a cloud session.
const pull = `repos/${repository}/pulls/${number}`;
const description = {
  read: async (): Promise<string | null> => {
    const { out, err, code } = await run(["gh", "api", pull]);
    if (err.includes("HTTP 404")) return null;
    if (code !== 0) throw new Error(`GitHub did not give the pull request: ${err}`);
    return z.object({ body: z.string().nullable() }).parse(JSON.parse(out)).body ?? "";
  },
  write: async (body: string): Promise<void> => {
    const { err, code } = await run(
      ["gh", "api", "-X", "PATCH", pull, "--input", "-"],
      JSON.stringify({ body }),
    );
    if (code !== 0) throw new Error(`GitHub refused the new description: ${err}`);
  },
};
const fromGit = async (...args: string[]): Promise<string> => (await run(["git", ...args])).out;

const pictures = files.map((file) => ({
  caption: captionOf(basename(file)),
  now: readFileSync(file),
  before: beforeOf(file),
}));
const { shown, same } = await publishPictures({
  remote: await fromGit("remote", "get-url", "origin"),
  page: `https://github.com/${repository}`,
  number: Number(number),
  pictures,
  description,
  author: { name: await fromGit("config", "user.name"), email: await fromGit("config", "user.email") },
});
for (const caption of shown) console.log(`shown: ${caption}`);
for (const caption of same) console.log(`left out, it looks the same as before: ${caption}`);
console.log(`https://github.com/${repository}/pull/${number}`);
