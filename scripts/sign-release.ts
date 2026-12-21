// `AGENTHUB_RELEASE_SIGNING_KEY=<pem> bun scripts/sign-release.ts <folder>`: signs SHA256SUMS with
// the Ed25519 key (PKCS #8 PEM) and writes SHA256SUMS.sig. It then checks the signature with the
// public key in src/server/platform/release-key.ts, so a wrong key fails here, not on a person's
// computer.
import { createPrivateKey, sign } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  checksumsFileName,
  signatureFileName,
  verifyChecksumsSignature,
} from "../src/server/platform/release-files.ts";
import { releasePublicKey } from "../src/server/platform/release-key.ts";

const folder = process.argv[2];
const pem = process.env["AGENTHUB_RELEASE_SIGNING_KEY"] ?? "";
if (folder === undefined || pem.trim() === "") {
  console.error("Usage: AGENTHUB_RELEASE_SIGNING_KEY=<pem> bun scripts/sign-release.ts <folder>");
  process.exit(2);
}
if (releasePublicKey === null) {
  console.error("src/server/platform/release-key.ts has no public key. Run bun scripts/new-release-key.ts.");
  process.exit(1);
}
const checksums = readFileSync(join(folder, checksumsFileName), "utf8");
const signature = sign(null, Buffer.from(checksums, "utf8"), createPrivateKey(pem)).toString("base64");
if (!verifyChecksumsSignature(checksums, signature)) {
  console.error("The signing key does not match the public key in src/server/platform/release-key.ts.");
  process.exit(1);
}
writeFileSync(join(folder, signatureFileName), `${signature}\n`);
console.log(`Signed ${join(folder, checksumsFileName)}.`);
