// What `scripts/smoke-install.ts` checks only on a Mac: launchd, the menu bar and the signature.
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { launchAgentPath, launchctlCommands } from "../../src/server/platform/launchd.ts";
import { readLocalStatus } from "../../src/server/platform/local-server.ts";
import { macApp } from "../../src/server/platform/menu-entry-mac.ts";
import { readStoredPort } from "../../src/server/platform/port.ts";
import { SmokeFailure } from "./smoke-entry.ts";

interface Installed {
  readonly installed: string;
  readonly home: string;
  readonly env: Record<string, string | undefined>;
}

const commands = launchctlCommands(homedir());
const job = commands.start.at(-1) ?? "";

function run(command: readonly string[], env?: Installed["env"]): { code: number; out: string } {
  const result = Bun.spawnSync([...command], { ...(env === undefined ? {} : { env }), timeout: 60_000 });
  return { code: result.exitCode, out: `${result.stdout.toString()}${result.stderr.toString()}`.trim() };
}

function check(good: boolean, what: string): void {
  if (!good) throw new SmokeFailure(what);
  console.log(`[ok] ${what}`);
}

const supervisorPid = (): number =>
  Number(/\bpid = (\d+)/.exec(run(["launchctl", "print", job]).out)?.[1] ?? 0);
const childrenOf = (pid: number): string =>
  run(["ps", "-axo", "ppid=,pid=,command="])
    .out.split("\n")
    .filter((line) => line.trim().startsWith(`${String(pid)} `))
    .join("\n");

export async function macSmoke({ installed, home, env }: Installed): Promise<void> {
  const status = (): ReturnType<typeof readLocalStatus> =>
    readLocalStatus(readStoredPort(join(home, "state", "port.json")) ?? 0);
  const until = async (what: string, look: () => Promise<boolean> | boolean): Promise<void> => {
    for (let attempt = 0; attempt < 120; attempt += 1) {
      if (await look()) {
        check(true, what);
        return;
      }
      await Bun.sleep(500);
    }
    throw new SmokeFailure(`${what}: not in a minute`);
  };
  const isUp = async (): Promise<boolean> => (await status()) !== null;
  // A busy Mac can answer late.
  const serverPid = async (): Promise<number> => {
    let pid = 0;
    await until("an answer of Agent Hub", async () => (pid = (await status())?.pid ?? 0) > 0);
    return pid;
  };

  check(run(["codesign", "--verify", "--strict", installed]).code === 0, "the signature is valid");
  check(
    run(["codesign", "-d", "-r-", installed]).out.includes('identifier "com.triunitystudios.agenthub"'),
    "the signature names Agent Hub and not one build",
  );
  check(run(["plutil", "-lint", launchAgentPath(homedir())]).code === 0, "the LaunchAgent is well formed");

  // What happens at the next sign-in: launchd reads the file again and starts what it says.
  run([installed, "stop"], env);
  run(commands.unload);
  await until("launchd forgot the entry", () => run(["launchctl", "print", job]).code !== 0);
  check(run(commands.load).code === 0, "launchd takes the entry");
  await until("Agent Hub starts at sign-in", isUp);
  const first = supervisorPid();
  check(first > 0, "launchd runs the supervisor");
  await until("the icon is in the menu bar", () => childrenOf(first).includes("osascript"));
  const log = (): string => readFileSync(join(home, "logs", "agenthub.log"), "utf8");
  check(!/tray icon (?:stopped|failed|did not start)/.test(log()), "the icon goes on");

  // A crash of the server, and then of the supervisor itself.
  const server = await serverPid();
  process.kill(server, "SIGKILL");
  await until("the server starts again after a crash", async () => {
    const pid = (await status())?.pid ?? server;
    return pid !== server;
  });
  // The supervisor alone: its server stays behind, and the new supervisor has to take over.
  process.kill(first, "SIGKILL");
  await until("launchd starts the supervisor again after a crash", async () => {
    const now = supervisorPid();
    return now > 0 && now !== first && (await status())?.supervised === true;
  });
  await until("only one icon is left", () => run(["pgrep", "-x", "osascript"]).out.split("\n").length === 1);

  run([installed, "stop"], env);
  await Bun.sleep(12_000);
  check((await status()) === null && supervisorPid() === 0, "after a Quit, launchd leaves it stopped");
  run([installed, "start"], env);
  await until("it starts again by hand, through launchd", async () => supervisorPid() > 0 && (await isUp()));

  const awake = Bun.spawn(["sh", "-c", 'exec caffeinate -i -w "$AGENTHUB_AWAKE_FOR"'], {
    env: { ...process.env, AGENTHUB_AWAKE_FOR: String(await serverPid()) },
  });
  await until("caffeinate keeps the Mac awake", () =>
    new RegExp(`pid ${String(awake.pid)}\\(caffeinate\\)`).test(run(["pmset", "-g", "assertions"]).out),
  );
  run([installed, "restart"], env);
  await until("it lets go when Agent Hub ends", () => awake.exitCode !== null);
  await until("Agent Hub is back after a restart", isUp);
}

// Agent Hub updates itself while launchd runs it. launchd gives its jobs the variables of the session.
export async function macUpdate(
  { installed, home, env }: Installed,
  release: Readonly<Record<string, string>>,
  version: string,
): Promise<void> {
  const status = (): ReturnType<typeof readLocalStatus> =>
    readLocalStatus(readStoredPort(join(home, "state", "port.json")) ?? 0);
  const until = async (what: string, look: () => Promise<boolean>): Promise<void> => {
    for (let attempt = 0; attempt < 120; attempt += 1) {
      if (await look()) {
        check(true, what);
        return;
      }
      await Bun.sleep(500);
    }
    throw new SmokeFailure(`${what}: not in a minute`);
  };
  try {
    for (const [name, value] of Object.entries(release)) run(["launchctl", "setenv", name, value]);
    run([installed, "stop"], env);
    run([installed, "start"], env);
    const before = supervisorPid();
    check(before > 0 && (await status()) !== null, "launchd runs Agent Hub before the update");
    console.log(run([installed, "update"], env).out);
    await until("the new version runs", async () => (await status())?.version === version);
    await until("launchd runs a new supervisor after the update", () =>
      Promise.resolve(supervisorPid() > 0 && supervisorPid() !== before),
    );
  } catch (error) {
    // launchd says why it does not start a program.
    console.log(run(["launchctl", "print", job]).out);
    throw error;
  } finally {
    for (const name of Object.keys(release)) run(["launchctl", "unsetenv", name]);
  }
}

export function checkMacGone(): void {
  check(!existsSync(launchAgentPath(homedir())), "the uninstall took the start at sign-in away");
  check(!existsSync(macApp(homedir())), "the uninstall took the app away");
  check(run(["launchctl", "print", job]).code !== 0, "launchd forgot Agent Hub");
}
