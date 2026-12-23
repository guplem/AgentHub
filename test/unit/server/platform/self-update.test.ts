import { afterEach, beforeEach, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { releaseSource, UpdateError } from "../../../../src/server/platform/release-source.ts";
import {
  asideName,
  checkRelease,
  installRelease,
  isUpdate,
  newestFor,
} from "../../../../src/server/platform/self-update.ts";
import { otherPublicKey, testPublicKey, writeRelease } from "./release-fixture.ts";

let root = "";
let releases = "";
let exe = "";
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "agenthub-update-"));
  releases = join(root, "release");
  exe = join(root, "bin", "agenthub");
  writeRelease(join(root, "bin"), "0.0.0", { agenthub: "old program" });
});
afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

const source = (key: string = testPublicKey): ReturnType<typeof releaseSource> =>
  releaseSource({ AGENTHUB_RELEASE_DIR: releases, AGENTHUB_RELEASE_PUBLIC_KEY: key });
const target = { executablePath: "", platform: "linux" as const, arch: "x64" };

async function failure(run: () => Promise<unknown>): Promise<UpdateError> {
  try {
    await run();
  } catch (error) {
    if (error instanceof UpdateError) return error;
    throw error;
  }
  throw new Error("expected an update error");
}

test("a release signed with the key is read, and only a higher version counts as an update", async () => {
  writeRelease(releases, "1.2.4", { "agenthub-linux-x64": "new program" });
  const check = await checkRelease(source());
  expect(check.version).toBe("1.2.4");
  expect(isUpdate(check, "1.2.3", "linux", "x64")).toBe(true);
  expect(isUpdate(check, "1.2.4", "linux", "x64")).toBe(false);
  expect(isUpdate(check, "1.10.0", "linux", "x64")).toBe(false);
});

test("a release signed with another key is refused", async () => {
  writeRelease(releases, "1.2.4", { "agenthub-linux-x64": "new program" });
  expect((await failure(() => checkRelease(source(otherPublicKey)))).reason).toBe("unsigned");
});

test("with no key at all, no release counts as signed", async () => {
  writeRelease(releases, "1.2.4", { "agenthub-linux-x64": "new program" });
  const noKey = releaseSource({ AGENTHUB_RELEASE_DIR: releases });
  expect((await failure(() => checkRelease({ ...noKey, publicKey: null }))).reason).toBe("unsigned");
});

test("the new file takes the old one's place once it says its version, and the old one stays aside", async () => {
  writeRelease(releases, "1.2.4", { "agenthub-linux-x64": "new program" });
  const check = await checkRelease(source());
  const probed: string[] = [];
  await installRelease(source(), check, { ...target, executablePath: exe }, (path) => {
    probed.push(readFileSync(path, "utf8"));
    return Promise.resolve("1.2.4");
  });
  expect(probed).toEqual(["new program"]);
  expect(readFileSync(exe, "utf8")).toBe("new program");
  expect(readFileSync(`${exe}.old`, "utf8")).toBe("old program");
  expect(existsSync(`${exe}.new`)).toBe(false);
});

test("a download that does not match its signed checksum changes nothing", async () => {
  writeRelease(
    releases,
    "1.2.4",
    { "agenthub-linux-x64": "new program" },
    { listed: { "agenthub-linux-x64": "0".repeat(64) } },
  );
  const check = await checkRelease(source());
  const error = await failure(() =>
    installRelease(source(), check, { ...target, executablePath: exe }, () => Promise.resolve("1.2.4")),
  );
  expect(error.reason).toBe("unverified");
  expect(readFileSync(exe, "utf8")).toBe("old program");
});

test("a new file that does not start, or says another version, changes nothing", async () => {
  writeRelease(releases, "1.2.4", { "agenthub-linux-x64": "new program" });
  const check = await checkRelease(source());
  for (const printed of [null, "1.2.3"]) {
    const error = await failure(() =>
      installRelease(source(), check, { ...target, executablePath: exe }, () => Promise.resolve(printed)),
    );
    expect(error.reason).toBe("not_starting");
    expect(readFileSync(exe, "utf8")).toBe("old program");
    expect(existsSync(`${exe}.new`)).toBe(false);
  }
});

test("a computer with no build gets a plain refusal", async () => {
  writeRelease(releases, "1.2.4", { "agenthub-linux-x64": "new program" });
  const check = await checkRelease(source());
  const error = await failure(() =>
    installRelease(source(), check, { executablePath: exe, platform: "darwin", arch: "arm64" }),
  );
  expect(error.reason).toBe("no_build");
});

test("old leftovers go, and a file that cannot go gets a unique name", () => {
  const folder = join(root, "bin");
  writeFileSync(join(folder, "agenthub.old-123"), "");
  writeFileSync(join(folder, "agenthub.old-mine"), "");
  expect(asideName(exe)).toBe(`${exe}.old`);
  expect(readdirSync(folder).sort()).toEqual([
    "SHA256SUMS",
    "SHA256SUMS.sig",
    "agenthub",
    "agenthub.old-mine",
  ]);
});

test("the release folder answers a missing file as unreachable", async () => {
  expect((await failure(() => checkRelease(source()))).reason).toBe("offline");
});

test("the new files of earlier failed tries go, and a person's own files stay", () => {
  const folder = join(root, "bin");
  writeFileSync(join(folder, "agenthub.new-123"), "");
  writeFileSync(join(folder, "agenthub.new-notes"), "");
  asideName(exe);
  expect(readdirSync(folder).sort()).toEqual([
    "SHA256SUMS",
    "SHA256SUMS.sig",
    "agenthub",
    "agenthub.new-notes",
  ]);
});

// The Mac files can miss one release. That is no failed update: the next release brings them.
test("a release with no Mac files is no update for a Mac, and shows no error", () => {
  const checksums = new Map([["agenthub-linux-x64", "a"]]);
  expect(isUpdate({ version: "2.0.0", checksums }, "1.0.0", "darwin", "arm64")).toBe(false);
  // The person must not read that a version which this Mac does not have is the newest.
  expect(newestFor({ version: "2.0.0", checksums }, "1.0.0", "darwin", "arm64")).toBe("1.0.0");
  expect(newestFor({ version: "2.0.0", checksums }, "1.0.0", "linux", "x64")).toBe("2.0.0");
  checksums.set("agenthub-macos-arm64", "b");
  expect(newestFor({ version: "2.0.0", checksums }, "1.0.0", "darwin", "arm64")).toBe("2.0.0");
  expect(isUpdate({ version: "2.0.0", checksums }, "1.0.0", "darwin", "arm64")).toBe(true);
});

// A timer that stays behind kept Agent Hub from ending: it was away for a minute after each update.
test("the check of a new program leaves nothing behind that keeps Agent Hub alive", async () => {
  const module = JSON.stringify(join(import.meta.dir, "../../../../src/server/platform/self-update.ts"));
  const program = `
    const { systemVersionProbe } = await import(${module});
    console.log(await systemVersionProbe(process.execPath));`;
  const child = Bun.spawn([process.execPath, "-e", program], { stdout: "ignore", stderr: "inherit" });
  const ended = await Promise.race([child.exited, Bun.sleep(8_000).then(() => "still waiting")]);
  child.kill();
  expect(ended).toBe(0);
}, 20_000);
