// `bun scripts/release-guard.ts <version> <sha>`: sets `publish=true|false` in GITHUB_OUTPUT and
// prints why a stale run does not publish. Needs the tags (fetch-depth: 0).
import { appendFileSync } from "node:fs";
import { publishDecision } from "./lib/release-guard.ts";

const [version, sha] = process.argv.slice(2);
if (version === undefined || sha === undefined) {
  console.error("Usage: bun scripts/release-guard.ts <version> <sha>");
  process.exit(2);
}
const tags = Bun.spawnSync(["git", "tag", "--list", "v*"], { stdout: "pipe" })
  .stdout.toString()
  .split(/\r?\n/);
const decision = publishDecision(version, tags, (tag) => {
  return Bun.spawnSync(["git", "merge-base", "--is-ancestor", tag, sha]).exitCode === 0;
});
const output = process.env["GITHUB_OUTPUT"];
if (output !== undefined && output !== "") appendFileSync(output, `publish=${String(decision.publish)}\n`);
if (!decision.publish) console.log(`::notice title=Release skipped::${decision.reason}`);
