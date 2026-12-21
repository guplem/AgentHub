// Fails when a code file passes the line limit. Split such a file. Tests are exempt.
import { readFileSync } from "node:fs";
import { isChecked, lineLimit, oversized } from "./lib/file-size.ts";

const listed = Bun.spawnSync(["git", "ls-files", "--cached", "--others", "--exclude-standard"], {
  stdout: "pipe",
});
const paths = listed.stdout
  .toString()
  .split("\n")
  .filter((path) => path !== "" && isChecked(path));
const files = paths.flatMap((path) => {
  try {
    return [{ path, lines: readFileSync(path, "utf8").split("\n").length }];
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
