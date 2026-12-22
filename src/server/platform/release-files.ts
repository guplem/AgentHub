// The files of a release. The release workflow lists the SHA-256 of each binary in SHA256SUMS,
// with a `# version X.Y.Z` line, and signs that file with Ed25519 (SHA256SUMS.sig). An installed
// Agent Hub checks the signature with the public key it carries before it replaces itself.
// Keep every name here stable: the updater and the install scripts depend on them.
import { createHash, createPublicKey, verify } from "node:crypto";
import { releasePublicKey } from "./release-key.ts";

export const checksumsFileName = "SHA256SUMS";
export const signatureFileName = "SHA256SUMS.sig";
export const releaseAssets = [
  "agenthub-linux-arm64",
  "agenthub-linux-x64",
  "agenthub-windows-x64.exe",
] as const;
// Apart from the others: a problem on macOS must never hold the other systems back.
export const macosAssets = ["agenthub-macos-arm64", "agenthub-macos-x64"] as const;

// The install and uninstall scripts, published beside the binaries. They come over HTTPS from the
// release and check the binary against SHA256SUMS; the README and the guide link to them by name.
export const installScripts = ["install.ps1", "install.sh", "uninstall.ps1", "uninstall.sh"] as const;

export function assetNameFor(platform: NodeJS.Platform, arch: string): string | null {
  if (platform === "win32" && arch === "x64") return "agenthub-windows-x64.exe";
  if (platform === "linux" && (arch === "x64" || arch === "arm64")) return `agenthub-linux-${arch}`;
  if (platform === "darwin" && (arch === "x64" || arch === "arm64")) return `agenthub-macos-${arch}`;
  return null;
}

export function sha256Hex(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

export function checksumsText(version: string, files: readonly { name: string; sha256: string }[]): string {
  const lines = [...files]
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
    .map((file) => `${file.sha256}  ${file.name}`);
  return `# version ${version}\n${lines.join("\n")}\n`;
}

// The version the signed checksums name. The tag comes from unsigned GitHub data, so only this line
// proves which version a file is: an old signed build cannot come back under a new tag.
export function signedVersion(text: string): string | null {
  return /^# version (\S+)$/m.exec(text)?.[1] ?? null;
}

export function parseChecksums(text: string): Map<string, string> {
  const checksums = new Map<string, string>();
  for (const line of text.split(/\r?\n/)) {
    const match = /^([0-9a-f]{64})\s+\*?(\S+)$/.exec(line.trim());
    if (match?.[1] !== undefined && match[2] !== undefined) checksums.set(match[2], match[1]);
  }
  return checksums;
}

export function verifyChecksumsSignature(
  text: string,
  signatureBase64: string,
  publicKeyBase64: string | null = releasePublicKey,
): boolean {
  if (publicKeyBase64 === null) return false;
  try {
    const key = createPublicKey({ key: Buffer.from(publicKeyBase64, "base64"), format: "der", type: "spki" });
    return verify(null, Buffer.from(text, "utf8"), key, Buffer.from(signatureBase64.trim(), "base64"));
  } catch {
    return false;
  }
}
