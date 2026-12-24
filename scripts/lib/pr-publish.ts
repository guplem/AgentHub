// Puts the pictures of a pull request in the branch `captures`, which never merges, and shows them in
// its description. GitHub cannot attach a file to a description from a script. The files go with git,
// because a cloud session may not write files through the API. It works in a temporary repository, so
// it touches no file, branch or hook of this copy.
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import { galleryOf, Picture, withGallery, withPictures } from "./pr-gallery.ts";

// The description of the pull request. Null when there is no such pull request.
export interface Description {
  readonly read: () => Promise<string | null>;
  readonly write: (body: string) => Promise<void>;
}

export interface NewPicture {
  readonly caption: string;
  readonly now: Uint8Array;
  readonly before: Uint8Array | null;
}

export interface PublishOptions {
  // Where git finds the repository.
  readonly remote: string;
  // The address of the page of the repository.
  readonly page: string;
  readonly number: number;
  readonly pictures: readonly NewPicture[];
  readonly description: Description;
  // The name and the address of the person, for the commit.
  readonly author: { readonly name: string; readonly email: string };
}

const branch = "captures";
const ref = `refs/heads/${branch}`;
const tries = 8;

const sameBytes = (one: Uint8Array, other: Uint8Array): boolean => Buffer.compare(one, other) === 0;

type Git = (args: readonly string[], input?: Uint8Array | string) => Promise<string>;

function gitIn(folder: string, { name, email }: PublishOptions["author"]): Git {
  // Inside a git hook, these name another repository.
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith("GIT_")));
  return async (args, input) => {
    const child = Bun.spawn(
      ["git", "-C", folder, "-c", `user.name=${name}`, "-c", `user.email=${email}`, ...args],
      {
        env: { ...env, LC_ALL: "C" },
        stdin: input === undefined ? "ignore" : Buffer.from(input),
        stdout: "pipe",
        stderr: "pipe",
      },
    );
    const [out, err, code] = await Promise.all([
      new Response(child.stdout).text(),
      new Response(child.stderr).text(),
      child.exited,
    ]);
    if (code !== 0) throw new Error(`git ${args[0] ?? ""} failed: ${err.trim()}`);
    return out.trim();
  };
}

// Commits the pictures on top of the branch as it is now, and pushes that commit.
async function commitOnce(
  git: Git,
  { remote, number }: PublishOptions,
  blobs: ReadonlyMap<string, string>,
  change: (old: readonly Picture[]) => Picture[],
): Promise<{ readonly commit: string; readonly pictures: Picture[] }> {
  const folder = `pr-${String(number)}`;
  const there = (await git(["ls-remote", remote, ref])) !== "";
  if (there) await git(["fetch", "--quiet", "--depth=1", "--no-tags", remote, ref]);
  // The branch may have moved since the question: the commit that arrived is the one that is here.
  const tip = there ? await git(["rev-parse", "FETCH_HEAD"]) : "";
  await git(["read-tree", tip === "" ? "--empty" : tip]);
  const list = `${folder}/pictures.json`;
  const known = tip !== "" && (await git(["ls-files", "--", list])) !== "";
  const old = known ? z.array(Picture).parse(JSON.parse(await git(["show", `:${list}`]))) : [];
  const pictures = change(old);
  const used = new Set(pictures.flatMap(({ now, before }) => (before === undefined ? [now] : [now, before])));
  const listed = await git(["hash-object", "-w", "--stdin"], `${JSON.stringify(pictures, null, 2)}\n`);
  const lines = [...blobs, ["pictures.json", listed] as const].map(
    ([name, sha]) => `100644 ${sha}\t${folder}/${name}\n`,
  );
  for (const path of (await git(["ls-files", "--", folder])).split("\n"))
    if (path !== "" && path !== list && !used.has(path.slice(folder.length + 1)))
      lines.push(`0 ${"0".repeat(40)}\t${path}\n`);
  await git(["update-index", "--index-info"], lines.join(""));
  const commit = await git([
    "commit-tree",
    await git(["write-tree"]),
    ...(tip === "" ? [] : ["-p", tip]),
    "-m",
    `docs: show the pictures of pull request ${String(number)}`,
  ]);
  // Never by force: a branch that moved meanwhile holds the pictures of another pull request.
  await git(["push", "--quiet", remote, `${commit}:${ref}`]);
  return { commit, pictures };
}

const moved =
  /fetch first|non-fast-forward|already exists|cannot lock ref|failed to update ref|reference broken/i;

// Gives the captions that show now, and those that look the same as before.
export async function publishPictures(
  options: PublishOptions,
): Promise<{ readonly shown: string[]; readonly same: string[] }> {
  const { number, page, description } = options;
  if ((await description.read()) === null) throw new Error(`There is no pull request ${String(number)}.`);
  const isSame = ({ now, before }: NewPicture): boolean => before !== null && sameBytes(now, before);
  const same = options.pictures.filter(isSame).map(({ caption }) => caption);
  const folder = await mkdtemp(join(tmpdir(), "agenthub-pictures-"));
  try {
    const git = gitIn(folder, options.author);
    await git(["init", "--quiet"]);
    const blobs = new Map<string, string>();
    const keep = async (bytes: Uint8Array): Promise<string> => {
      const sha = await git(["hash-object", "-w", "--stdin"], bytes);
      // Named after its content, so a second run with the same picture changes nothing.
      const name = `${sha.slice(0, 16)}.png`;
      blobs.set(name, sha);
      return name;
    };
    const added: Picture[] = [];
    for (const picture of options.pictures) {
      if (isSame(picture)) continue;
      const { caption, now, before } = picture;
      added.push({
        caption,
        now: await keep(now),
        ...(before === null ? {} : { before: await keep(before) }),
      });
    }
    for (let attempt = 1; ; attempt += 1) {
      try {
        const { commit, pictures } = await commitOnce(git, options, blobs, (old) =>
          withPictures(old, added, same),
        );
        const url = (file: string): string => `${page}/blob/${commit}/pr-${String(number)}/${file}?raw=true`;
        // Read again just before the write, so a text that somebody changed meanwhile stays.
        await description.write(withGallery((await description.read()) ?? "", galleryOf(pictures, url)));
        return { shown: added.map(({ caption }) => caption), same };
      } catch (error) {
        // Another agent added its pictures at the same moment: start again from the new tip.
        if (attempt === tries || !moved.test(String(error))) throw error;
        await Bun.sleep(attempt * 100 + Math.random() * 400);
      }
    }
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}
