import { expect, test } from "bun:test";
import { generateKeyPairSync, sign } from "node:crypto";
import {
  assetNameFor,
  macosAssets,
  checksumsText,
  parseChecksums,
  releaseAssets,
  signedVersion,
  verifyChecksumsSignature,
} from "../../../../src/server/platform/release-files.ts";

test("the asset names stay stable for the updater", () => {
  expect(releaseAssets).toEqual(["agenthub-linux-arm64", "agenthub-linux-x64", "agenthub-windows-x64.exe"]);
  expect(assetNameFor("win32", "x64")).toBe("agenthub-windows-x64.exe");
  expect(assetNameFor("linux", "arm64")).toBe("agenthub-linux-arm64");
  expect(macosAssets).toEqual(["agenthub-macos-arm64", "agenthub-macos-x64"]);
  expect(assetNameFor("darwin", "arm64")).toBe("agenthub-macos-arm64");
  expect(assetNameFor("darwin", "x64")).toBe("agenthub-macos-x64");
  expect(assetNameFor("freebsd", "x64")).toBeNull();
});

test("the checksums name their version, and read back", () => {
  const text = checksumsText("0.2.0", [
    { name: "agenthub-linux-x64", sha256: "a".repeat(64) },
    { name: "agenthub-windows-x64.exe", sha256: "b".repeat(64) },
  ]);
  expect(text).toBe(
    `# version 0.2.0\n${"a".repeat(64)}  agenthub-linux-x64\n${"b".repeat(64)}  agenthub-windows-x64.exe\n`,
  );
  expect(signedVersion(text)).toBe("0.2.0");
  expect(parseChecksums(text).get("agenthub-windows-x64.exe")).toBe("b".repeat(64));
});

test("a signature checks only with the matching key and the exact text", () => {
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  const publicBase64 = publicKey.export({ format: "der", type: "spki" }).toString("base64");
  const text = "# version 0.2.0\n";
  const signature = sign(null, Buffer.from(text), privateKey).toString("base64");
  expect(verifyChecksumsSignature(text, signature, publicBase64)).toBe(true);
  expect(verifyChecksumsSignature(`${text} `, signature, publicBase64)).toBe(false);
  const other = generateKeyPairSync("ed25519")
    .publicKey.export({ format: "der", type: "spki" })
    .toString("base64");
  expect(verifyChecksumsSignature(text, signature, other)).toBe(false);
  expect(verifyChecksumsSignature(text, signature, null)).toBe(false);
});
