// `bun scripts/write-checksums.ts <folder> <version>`: writes SHA256SUMS for the release binaries, and
// prints their names, for the step that publishes them.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { checksumsFileName, checksumsText, sha256Hex } from "../src/server/platform/release-files.ts";
import { assetsToPublish } from "./lib/release-assets.ts";

const [folder, version] = process.argv.slice(2);
if (folder === undefined || version === undefined) {
  console.error("Usage: bun scripts/write-checksums.ts <folder> <version>");
  process.exit(2);
}
const { files: names, missing } = assetsToPublish(readdirSync(folder));
if (missing.length > 0) {
  console.error(`The release misses ${missing.join(", ")}.`);
  process.exit(1);
}
const files = names.map((name) => ({ name, sha256: sha256Hex(readFileSync(join(folder, name))) }));
writeFileSync(join(folder, checksumsFileName), checksumsText(version, files));
console.error(`Wrote ${join(folder, checksumsFileName)}.`);
console.log(names.join(" "));
