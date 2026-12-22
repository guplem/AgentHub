// Prints the next version from the commit titles since the last `v*` tag (never below the version of
// `package.json`), writes the release
// notes, and sets `version` in GITHUB_OUTPUT (empty when nothing releases).
import { appendFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import packageFile from "../package.json" with { type: "json" };
import { parseGitLog } from "./lib/conventional.ts";
import { latestVersionTag, nextVersion, releaseNotes } from "./lib/release-version.ts";

function git(args: readonly string[]): string {
  const result = Bun.spawnSync(["git", ...args], { stdout: "pipe", stderr: "pipe" });
  if (result.exitCode !== 0) throw new Error(`git ${args.join(" ")} failed: ${result.stderr.toString()}`);
  return result.stdout.toString();
}

const { values } = parseArgs({
  options: {
    sha: { type: "string", default: "HEAD" },
    notes: { type: "string", default: "release-notes.md" },
  },
});
const last = latestVersionTag(git(["tag", "--list", "v*", "--merged", values.sha]).split(/\r?\n/));
const range = last === null ? values.sha : `v${last}..${values.sha}`;
const commits = parseGitLog(git(["log", "--no-merges", "--format=%h%x1f%B%x1e", range]));
const version = nextVersion(last, commits, packageFile.version);
const output = process.env["GITHUB_OUTPUT"];
if (output !== undefined && output !== "") appendFileSync(output, `version=${version ?? ""}\n`);
if (version === null) {
  console.log(`Nothing to release since ${last === null ? "the start" : `v${last}`}.`);
} else {
  writeFileSync(values.notes, releaseNotes(commits));
  console.log(version);
}
