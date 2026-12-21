// Prints whether the public release key is set: "set" or "missing". The release workflow reads it,
// so the check never depends on how the source line is formatted.
import { releasePublicKey } from "../src/server/platform/release-key.ts";

process.stdout.write(releasePublicKey === null ? "missing" : "set");
