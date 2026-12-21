// `bun scripts/smoke-install.ts`: the install path of a person, on this computer, with no GitHub.
// It builds Agent Hub 0.0.1 into a local release folder, runs the install script of this system
// on it, checks that Agent Hub runs, then updates it to a signed 0.0.2 with `agenthub update`,
// and uninstalls it. The CI runs it on windows-latest and ubuntu-latest.
import { generateKeyPairSync, sign } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { checksumsText, sha256Hex } from "../src/server/platform/release-files.ts";

class SmokeFailure extends Error {}

const windows = process.platform === "win32";
const target = windows ? "windows-x64" : `linux-${process.arch}`;
const asset = windows ? "agenthub-windows-x64.exe" : `agenthub-linux-${process.arch}`;
const root = mkdtempSync(join(tmpdir(), "agenthub-install-smoke-"));
const installed = windows
  ? join(
      process.env["LOCALAPPDATA"] ?? join(homedir(), "AppData", "Local"),
      "Programs",
      "AgentHub",
      "agenthub.exe",
    )
  : join(homedir(), ".local", "bin", "agenthub");
const keys = generateKeyPairSync("ed25519");
const env = {
  ...process.env,
  AGENTHUB_HOME: join(root, "home"),
  AGENTHUB_LANG: "en",
  AGENTHUB_INSTALL_NO_OPEN: "1",
  AGENTHUB_UNINSTALL_YES: "1",
  // The tray would wait for a desktop that a CI runner may not show.
  AGENTHUB_TRAY: "0",
};

function run(command: string[], extra: Record<string, string> = {}): { code: number; out: string } {
  console.log(`$ ${command.join(" ")}`);
  const result = Bun.spawnSync(command, { env: { ...env, ...extra }, stdout: "pipe", stderr: "pipe" });
  const out = `${result.stdout.toString()}${result.stderr.toString()}`;
  console.log(out.trim());
  return { code: result.exitCode, out };
}

// Builds `version` into its own release folder with SHA256SUMS, signed when asked.
function release(version: string, signed: boolean): string {
  const folder = join(root, `release-${version}`);
  mkdirSync(folder, { recursive: true });
  const build = run([
    process.execPath,
    "scripts/build.ts",
    "--target",
    target,
    "--version",
    version,
    "--outdir",
    folder,
  ]);
  if (build.code !== 0) throw new SmokeFailure(`the build of ${version} failed`);
  const text = checksumsText(version, [
    { name: asset, sha256: sha256Hex(readFileSync(join(folder, asset))) },
  ]);
  writeFileSync(join(folder, "SHA256SUMS"), text);
  if (signed)
    writeFileSync(
      join(folder, "SHA256SUMS.sig"),
      sign(null, Buffer.from(text), keys.privateKey).toString("base64"),
    );
  return folder;
}

function expectIn(text: string, part: string, step: string): void {
  if (!text.includes(part)) throw new SmokeFailure(`${step}: expected "${part}"`);
}

async function smoke(): Promise<void> {
  const first = release("0.0.1", false);
  const script = resolve("install", windows ? "install.ps1" : "install.sh");
  const install = windows
    ? run(["powershell.exe", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", script], {
        AGENTHUB_INSTALL_FROM: first,
      })
    : run(["sh", script], { AGENTHUB_INSTALL_FROM: first });
  expectIn(install.out, "Agent Hub", "the install");
  if (!existsSync(installed)) throw new SmokeFailure(`the install put no program at ${installed}`);
  expectIn(run([installed, "version"]).out, "0.0.1", "the installed version");
  // The start can take a moment after the script ends.
  let status = run([installed, "status"]);
  for (let attempt = 0; attempt < 30 && !status.out.includes("running at"); attempt += 1) {
    await Bun.sleep(2_000);
    status = run([installed, "status"]);
  }
  expectIn(status.out, "running at", "the status after the install");
  expectIn(run([installed, "stop"]).out, "stopped", "the stop");

  const second = release("0.0.2", true);
  const publicKey = keys.publicKey.export({ type: "spki", format: "der" }).toString("base64");
  const update = run([installed, "update"], {
    AGENTHUB_RELEASE_DIR: second,
    AGENTHUB_RELEASE_PUBLIC_KEY: publicKey,
  });
  expectIn(update.out, "updated to 0.0.2", "the update");
  expectIn(run([installed, "version"]).out, "0.0.2", "the version after the update");

  const uninstall = windows
    ? run([
        "powershell.exe",
        "-NoProfile",
        "-ExecutionPolicy",
        "Bypass",
        "-File",
        resolve("install", "uninstall.ps1"),
      ])
    : run(["sh", resolve("install", "uninstall.sh")]);
  if (existsSync(installed)) throw new SmokeFailure(`the uninstall left ${installed}: ${uninstall.out}`);
  if (!existsSync(join(root, "home")))
    throw new SmokeFailure("the uninstall removed the data, though the answer was no");
}

try {
  await smoke();
  console.log("The install smoke test passed.");
} catch (error) {
  console.error(`The install smoke test failed: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
} finally {
  rmSync(root, { recursive: true, force: true });
}
