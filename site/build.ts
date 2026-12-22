// `bun run site [--out folder] [--release auto|X.Y.Z]`: builds the public website. With "auto",
// it asks GitHub for the latest release.
import { parseArgs } from "node:util";
import { buildSite } from "./lib/build-site.ts";
import { readRelease } from "./lib/release.ts";

const { values } = parseArgs({
  options: {
    out: { type: "string", default: "dist/site" },
    release: { type: "string", default: "auto" },
  },
});
const release = values.release === "auto" ? await readRelease() : values.release;
await buildSite({ out: values.out, release });
process.stdout.write(`${values.out}: release ${release}\n`);
