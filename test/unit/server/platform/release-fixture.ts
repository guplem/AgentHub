// A local release folder, signed with a test key, as the release workflow makes it on GitHub.
import { generateKeyPairSync, sign } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { checksumsText, sha256Hex } from "../../../../src/server/platform/release-files.ts";

const keys = generateKeyPairSync("ed25519");
export const testPublicKey = keys.publicKey.export({ type: "spki", format: "der" }).toString("base64");
export const otherPublicKey = generateKeyPairSync("ed25519")
  .publicKey.export({ type: "spki", format: "der" })
  .toString("base64");

export function signText(text: string): string {
  return sign(null, Buffer.from(text, "utf8"), keys.privateKey).toString("base64");
}

// Writes the assets, SHA256SUMS naming `version`, and its signature. Returns the folder.
export function writeRelease(
  folder: string,
  version: string,
  assets: Readonly<Record<string, string | Uint8Array>>,
  options: { readonly signature?: string; readonly listed?: Readonly<Record<string, string>> } = {},
): string {
  mkdirSync(folder, { recursive: true });
  const files = Object.entries(assets).map(([name, content]) => {
    const bytes = typeof content === "string" ? new TextEncoder().encode(content) : content;
    writeFileSync(join(folder, name), bytes);
    return { name, sha256: options.listed?.[name] ?? sha256Hex(bytes) };
  });
  const text = checksumsText(version, files);
  writeFileSync(join(folder, "SHA256SUMS"), text);
  writeFileSync(join(folder, "SHA256SUMS.sig"), `${options.signature ?? signText(text)}\n`);
  return folder;
}
