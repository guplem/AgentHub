// `bun scripts/new-release-key.ts`: makes a new Ed25519 key pair for signing releases, and prints
// what the owner does with each half. It writes nothing to disk.
import { generateKeyPairSync } from "node:crypto";

const { privateKey, publicKey } = generateKeyPairSync("ed25519");
const privatePem = privateKey.export({ format: "pem", type: "pkcs8" });
const publicBase64 = publicKey.export({ format: "der", type: "spki" }).toString("base64");

console.log(`A new release key pair. Keep this output private until step 2 is done.

1. The PRIVATE key goes into a GitHub secret, and nowhere else:
   GitHub, the repository, Settings, Secrets and variables, Actions, New repository secret.
   Name: AGENTHUB_RELEASE_SIGNING_KEY
   Value: the whole block below, from -----BEGIN to END PRIVATE KEY----- included.

${privatePem}
2. The PUBLIC key goes into the repository. Ask an agent session to set this line in
   src/server/platform/release-key.ts, in a pull request:

   export const releasePublicKey: string | null = "${publicBase64}";

3. After that pull request merges, the next release is signed. Until both steps are done, the
   release workflow builds and checks the binaries but publishes nothing.

Changing the key later breaks updates for copies that carry the old public key: do it only on
purpose, with a breaking-change commit.`);
