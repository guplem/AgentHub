// Fails when a commit title of the branch, or the pull request title, is not a conventional commit.
import { parseArgs } from "node:util";
import { isConventionalTitle, parseGitLog, unconventionalTitles } from "./lib/conventional.ts";

function git(args: readonly string[]): { readonly ok: boolean; readonly stdout: string } {
  const result = Bun.spawnSync(["git", ...args], { stdout: "pipe", stderr: "pipe" });
  return { ok: result.exitCode === 0, stdout: result.stdout.toString() };
}

function main(): number {
  const { values } = parseArgs({
    options: {
      base: { type: "string", default: "origin/main" },
      head: { type: "string", default: "HEAD" },
      title: { type: "string" },
    },
  });
  const bad: string[] = [];
  if (values.title !== undefined && !isConventionalTitle(values.title.trim())) {
    bad.push(`pull request title: ${values.title}`);
  }
  if (git(["rev-parse", "--verify", "--quiet", `${values.base}^{commit}`]).ok) {
    const log = git(["log", "--no-merges", "--format=%h%x1f%B%x1e", `${values.base}..${values.head}`]);
    if (!log.ok) {
      console.error(`git could not list ${values.base}..${values.head}.`);
      return 1;
    }
    bad.push(...unconventionalTitles(parseGitLog(log.stdout)));
  } else if (process.env["CI"] === "true") {
    console.error(`CI has no ${values.base} to compare with. Check out the whole history (fetch-depth: 0).`);
    return 1;
  } else {
    console.log(`No ${values.base} to compare with, so the commit titles are not checked.`);
  }
  if (bad.length > 0) {
    console.error(
      'These titles are not conventional commits, such as "feat(web): add the agent grid" or "fix!: move the data folder".',
    );
    console.error("The release version is computed from them. Follow the write-commit skill.");
    for (const line of bad) console.error(`  ${line}`);
    return 1;
  }
  return 0;
}

process.exit(main());
