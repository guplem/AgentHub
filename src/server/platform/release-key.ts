// The public half of the release signing key, as base64 SPKI DER. Null until the owner makes the
// key pair with `bun scripts/new-release-key.ts`. Change it only together with the GitHub secret
// AGENTHUB_RELEASE_SIGNING_KEY: a changed key is a breaking change for the update path.
export const releasePublicKey: string | null = null;
