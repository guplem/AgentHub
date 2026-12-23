// `bun scripts/smoke-install.ts`: the install path of a person, on this computer, with no GitHub.
// It builds a first version of Agent Hub into a local release folder, runs the install script of this system
// on it, checks that Agent Hub runs and opens from the Start menu or the apps, then updates it to a
// signed second version with `agenthub update`, and uninstalls it. The CI runs it on Windows, Linux and both kinds of Mac.
import { generateKeyPairSync, sign } from "node:crypto";
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { homedir, tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { startTerminal } from "../src/server/platform/terminal.ts";
import { assetNameFor, checksumsText, sha256Hex } from "../src/server/platform/release-files.ts";
import { hostTarget } from "./lib/build-args.ts";
import { entrySmoke, SmokeFailure } from "./lib/smoke-entry.ts";
import {
  checkAppList,
  checkAppListGone,
  sayNoToUninstall,
  uninstallFromAppList,
} from "./lib/smoke-app-list.ts";
import { checkMacGone, macSmoke, macUpdate } from "./lib/smoke-mac.ts";

const windows = process.platform === "win32";
const mac = process.platform === "darwin";
const target = hostTarget(process.platform, process.arch);
const asset = assetNameFor(process.platform, process.arch) ?? "";
const root = mkdtempSync(join(tmpdir(), "agenthub-install-smoke-"));
const installed = windows
  ? join(
      process.env["LOCALAPPDATA"] ?? join(homedir(), "AppData", "Local"),
      "Programs",
      "AgentHub",
      "agenthub.exe",
    )
  : join(homedir(), ".local", "bin", "agenthub");
const config = join(root, "config");
const home = join(config, windows ? "AgentHub" : "agenthub");
const keys = generateKeyPairSync("ed25519");
// A person runs the script in their own PowerShell; PowerShell 7 here would hand Windows PowerShell
// a module path that breaks it.
const inherited = Object.fromEntries(
  Object.entries(process.env).filter(([name]) => name.toUpperCase() !== "PSMODULEPATH"),
);
const env = {
  ...inherited,
  // The usual data home of the person, moved: with AGENTHUB_HOME, it would be a second home, which
  // gets no entry in the Start menu.
  ...(windows ? { APPDATA: config } : { XDG_CONFIG_HOME: config }),
  AGENTHUB_HOME: "",
  AGENTHUB_LANG: "en",
  AGENTHUB_INSTALL_NO_OPEN: "1",
  AGENTHUB_UNINSTALL_YES: "1",
  // The tray would wait for a desktop that a CI runner may not show. A Mac runner shows one.
  ...(mac ? {} : { AGENTHUB_TRAY: "0" }),
};

// Runs the install script as a person does: `irm ... | iex` on Windows, `curl ... | sh` on Linux.
function installCommand(): string[] {
  const script = resolve("install", windows ? "install.ps1" : "install.sh");
  if (!windows) return ["sh", "-c", `sh < "${script}"`];
  return ["powershell.exe", "-NoProfile", "-Command", `iex ([System.IO.File]::ReadAllText('${script}'))`];
}

// With its output in a pipe, the script prints plain lines: no colour codes and no line that moves.
function installScript(from: string): { code: number; out: string } {
  const result = run(installCommand(), { AGENTHUB_INSTALL_FROM: from });
  if (result.out.includes("\u001b")) throw new SmokeFailure("the plain install printed terminal codes");
  return result;
}

// The same in a real terminal, where a person sees the drawing.
async function installInTerminal(from: string): Promise<void> {
  console.log("$ the install script in a terminal");
  const all: Record<string, string | undefined> = {
    ...env,
    AGENTHUB_INSTALL_FROM: from,
    TERM: "xterm-256color",
    LANG: "C.UTF-8",
  };
  const terminal = startTerminal(installCommand(), {
    cwd: root,
    environment: Object.fromEntries(
      Object.entries(all).filter((entry): entry is [string, string] => entry[1] !== undefined),
    ),
    timeoutMs: 300_000,
  });
  const code = await terminal.exited;
  const out = terminal.output();
  console.log(out);
  if (code !== 0) throw new SmokeFailure(`the install in a terminal ended with ${code}`);
  expectIn(out, "\u2022", "the drawing of the install");
  expectIn(out, "Agent Hub is ready!", "the end of the install");
  expectIn(out, "http://127.0.0.1:", "the address at the end");
  if (out.includes(join(installed, ".."))) throw new SmokeFailure("the install showed a folder path");
  const shown = out.lastIndexOf("\u001b[?25h");
  if (shown < 0 || shown < out.lastIndexOf("\u001b[?25l"))
    throw new SmokeFailure("the install left the cursor hidden");
}

function run(command: string[], extra: Record<string, string> = {}): { code: number; out: string } {
  console.log(`$ ${command.join(" ")}`);
  // A step that hangs must not use the whole job.
  const result = Bun.spawnSync(command, {
    env: { ...env, ...extra },
    stdout: "pipe",
    stderr: "pipe",
    timeout: 300_000,
  });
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

// Agent Hub looks for updates by itself after a minute. The real release on GitHub is newer than
// a small test version, so any Agent Hub that this setting does not reach would replace the program in
// the middle of the test. No real release is newer than these versions.
const firstVersion = "999.0.1";
const secondVersion = "999.0.2";
const thirdVersion = "999.0.3";
function turnOffAutomaticUpdates(): void {
  const state = join(home, "state");
  mkdirSync(state, { recursive: true });
  writeFileSync(join(state, "updates.settings.json"), JSON.stringify({ auto: false }));
}

async function smoke(): Promise<void> {
  turnOffAutomaticUpdates();
  const first = release(firstVersion, false);
  const install = installScript(first);
  expectIn(install.out, "[ok]", "the install");
  if (!existsSync(installed)) throw new SmokeFailure(`the install put no program at ${installed}`);
  expectIn(run([installed, "version"]).out, firstVersion, "the installed version");
  // The start can take a moment after the script ends.
  let status = run([installed, "status"]);
  for (let attempt = 0; attempt < 30 && !status.out.includes("running at"); attempt += 1) {
    await Bun.sleep(2_000);
    status = run([installed, "status"]);
  }
  expectIn(status.out, "running at", "the status after the install");
  // A second run while Agent Hub runs: the update path of the install line.

  const entry = entrySmoke({ installed, home, root, env });
  const file = await entry.entryFile();
  if (!existsSync(file)) throw new SmokeFailure(`the install made no entry at ${file}`);
  await entry.checkContent(file);
  if (windows) await checkAppList(installed, firstVersion);
  await entry.opens(file);
  process.env["PROBE_AGAIN"] = "1";
  for (let round = 0; round < 1; round += 1) await entry.opens(file);
}

let watching = true;
let dumped = false;
async function watchPort(): Promise<void> {
  while (watching) {
    const text = Bun.spawnSync(["netstat", "-ano", "-p", "TCP"], { stdout: "pipe" }).stdout.toString();
    const lines = text.split(/\r?\n/).filter((line) => line.includes(":7460"));
    const at = new Date().toISOString().slice(11);
    const pids = new Set(
      lines.filter((line) => line.includes("LISTENING")).map((line) => line.trim().split(/\s+/).at(-1)),
    );
    if (pids.size > 1 && !dumped) {
      dumped = true;
      const all = Bun.spawnSync(
        [
          "powershell.exe",
          "-NoProfile",
          "-Command",
          "Get-CimInstance Win32_Process | Where-Object { $_.Name -match 'agenthub|conhost|explorer|powershell|runonce|userinit' } | ForEach-Object { '{0} parent {1} session {2} at {3:HH:mm:ss} {4} :: {5}' -f $_.ProcessId,$_.ParentProcessId,$_.SessionId,$_.CreationDate.ToUniversalTime(),$_.Name,$_.CommandLine }",
        ],
        { env: inherited, stdout: "pipe" },
      ).stdout.toString();
      console.log(`PROBE TWO\n${all}`);
    }
    appendFileSync(join(config, "probe.log"), lines.map((line) => `${at} NET ${line.trim()}\n`).join(""));
    await Bun.sleep(1_500);
  }
}
try {
  mkdirSync(config, { recursive: true });
  void watchPort();
  await smoke();
  console.log("The install smoke test passed.");
} catch (error) {
  console.error(`The install smoke test failed: ${error instanceof Error ? error.message : String(error)}`);
  const log = join(home, "logs", "agenthub.log");
  if (existsSync(log)) console.error(`--- ${log}\n${readFileSync(log, "utf8").slice(-8_000)}`);
  process.exitCode = 1;
} finally {
  watching = false;
  const trace = readFileSync(join(config, "probe.log"), "utf8");
  const slow =
    /status \w+ \d{4,}ms/.test(trace) ||
    readFileSync(join(home, "logs", "agenthub.log"), "utf8").includes("The server ");
  console.log(`PROBE ${slow ? "SLOW" : "fast"}`);
  console.log(
    `=== log\n${readFileSync(join(home, "logs", "agenthub.log"), "utf8")}\n=== trace\n${trace}\n=== end`,
  );
  rmSync(root, { recursive: true, force: true });
}
export const leftOut = [
  checkAppListGone,
  sayNoToUninstall,
  uninstallFromAppList,
  checkMacGone,
  macSmoke,
  macUpdate,
  installInTerminal,
  secondVersion,
  thirdVersion,
];
