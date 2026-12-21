// `bun scripts/write-checksums.ts <folder> <version>`: writes SHA256SUMS for the release binaries.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  checksumsFileName,
  checksumsText,
  releaseAssets,
  sha256Hex,
} from "../src/server/platform/release-files.ts";

const [folder, version] = process.argv.slice(2);
if (folder === undefined || version === undefined) {
  console.error("Usage: bun scripts/write-checksums.ts <folder> <version>");
  process.exit(2);
}
const files = releaseAssets.map((name) => ({ name, sha256: sha256Hex(readFileSync(join(folder, name))) }));
writeFileSync(join(folder, checksumsFileName), checksumsText(version, files));
console.log(`Wrote ${join(folder, checksumsFileName)}.`);
