// `bun run site [--out folder] [--release auto|none|X.Y.Z]`: builds the public website. With "auto",
// it asks GitHub whether a release exists, because the install lines work only then.
import { parseArgs } from "node:util";
import { buildSite } from "./lib/build-site.ts";
import { readRelease } from "./lib/release.ts";

const { values } = parseArgs({
  options: {
    out: { type: "string", default: "dist/site" },
    release: { type: "string", default: "auto" },
  },
});
const release =
  values.release === "auto" ? await readRelease() : values.release === "none" ? null : values.release;
await buildSite({ out: values.out, release });
process.stdout.write(`${values.out}: ${release === null ? "no release yet" : `release ${release}`}\n`);
