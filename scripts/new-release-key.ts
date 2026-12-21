// `bun scripts/new-release-key.ts`: makes a new Ed25519 key pair for signing releases, and prints
// what the owner does with each half. It writes nothing to disk.
import { generateKeyPairSync } from "node:crypto";

const { privateKey, publicKey } = generateKeyPairSync("ed25519");
const privatePem = privateKey.export({ format: "pem", type: "pkcs8" });
const publicBase64 = publicKey.export({ format: "der", type: "spki" }).toString("base64");

console.log(`A new release key pair. The PRIVATE key must stay secret forever: never save it in a
file, never commit it, never paste it into a chat or give it to an agent.

1. The PRIVATE key goes into a GitHub secret, and nowhere else:
   GitHub, the repository, Settings, Secrets and variables, Actions, New repository secret.
   Name: AGENTHUB_RELEASE_SIGNING_KEY
   Value: the whole block below, from -----BEGIN to END PRIVATE KEY----- included.

${privatePem}
2. The PUBLIC key goes into the repository. It is safe to share. Send only this line to an agent
   session and ask it to put it in src/server/platform/release-key.ts, in a pull request:

   export const releasePublicKey: string | null = "${publicBase64}";

3. When that pull request merges, its release is signed and published. To publish the current
   main without a new merge, run the Release workflow by hand: GitHub, Actions, Release, Run workflow.

4. Clear this terminal and its scrollback now.

Changing the key later breaks updates for copies that carry the old public key: do it only on
purpose, with a breaking-change commit. If step 1 is done and only step 2 is missing, do not make
a new pair: finish step 2 with this public key.`);
