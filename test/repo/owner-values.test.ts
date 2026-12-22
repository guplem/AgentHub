// The two values that only the owner can make. A copy with a broken one cannot update itself, or
// cannot offer backups to GitHub, and nothing else would tell before a person meets it.
import { expect, test } from "bun:test";
import { createPublicKey } from "node:crypto";
import { githubClientId } from "../../src/server/features/backups/github/config.ts";
import { releasePublicKey } from "../../src/server/platform/release-key.ts";

test("the release key is a real Ed25519 public key", () => {
  const key = createPublicKey({
    key: Buffer.from(releasePublicKey ?? "", "base64"),
    format: "der",
    type: "spki",
  });
  expect(key.asymmetricKeyType).toBe("ed25519");
});

test("the client id of the GitHub app is set", () => {
  expect(githubClientId({})).toMatch(/^Ov23li[A-Za-z0-9]{14}$/);
});
