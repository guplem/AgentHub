// Fails when a code file passes the line limit. Split such a file. Tests are exempt.
import { readFileSync } from "node:fs";
import { countLines, isChecked, lineLimit, oversized } from "./lib/file-size.ts";

const listed = Bun.spawnSync(["git", "ls-files", "--cached", "--others", "--exclude-standard"], {
  stdout: "pipe",
});
if (listed.exitCode !== 0) {
  console.error("git could not list the files, so their size is not checked.");
  process.exit(1);
}
const paths = listed.stdout
  .toString()
  .split("\n")
  .filter((path) => path !== "" && isChecked(path));
const files = paths.flatMap((path) => {
  try {
    return [{ path, lines: countLines(readFileSync(path, "utf8")) }];
  } catch {
    return [];
  }
});
const bad = oversized(files, lineLimit);
if (bad.length > 0) {
  console.error(`These files pass ${String(lineLimit)} lines. Split each one into smaller modules:`);
  for (const line of bad) console.error(`  ${line}`);
  process.exit(1);
}
