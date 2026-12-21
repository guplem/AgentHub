import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { readConfig, type AppConfig } from "../../config.ts";
import {
  hasSystemdUnit,
  systemdUnit,
  systemdUnitName,
  systemdUnitPath,
  windowsRunKeyCommands,
} from "../../platform/autostart.ts";
import { exitCodes } from "../../platform/exit-codes.ts";
import { runningInstancePid } from "../../platform/instance-lock.ts";
import { readLocalStatus } from "../../platform/local-server.ts";
import { defaultPort, nextFreePort, storePort } from "../../platform/port.ts";
import { systemLanguage, translate } from "../../platform/texts.ts";
import { agenthubPaths } from "../../state/paths.ts";
import type { CliContext, Command } from "../command.ts";
import { readConfigOrSay } from "../config-or-say.ts";
import { startAgentHub, stopAgentHub } from "../lifecycle.ts";
import { messages } from "../messages/service.ts";
import { reportStart, sayLifecycle } from "../say-start.ts";

type Text = keyof (typeof messages)["en"];

// A step such as `reg` or `systemctl` must never hang the install.
const stepTimeoutMs = 30_000;
// The result of a step that could not start or did not end in time: never a real exit code.
const noAnswer = -1;
// `reg query` ends with 1 when the value is not there.
const regValueMissing = 1;

function say(context: CliContext, key: Text, values?: Record<string, string | number>): string {
  return `${translate(messages, systemLanguage(context.env), key, values)}\n`;
}

async function run(context: CliContext, command: readonly string[]): Promise<number> {
  const step = context.system.spawn(command, { detached: false, env: context.env }).catch(() => noAnswer);
  return Promise.race([step, context.system.sleep(stepTimeoutMs).then(() => noAnswer)]);
}

// The port rule of docs/product.md: at install, 7460, or the next free port when another program
// uses it. A stored port stays as it is, and so does this home's own Agent Hub on 7460. Another
// person's Agent Hub on the same computer counts as another program.
async function choosePort(context: CliContext, config: AppConfig): Promise<AppConfig> {
  if (config.portSource !== "default") return config;
  const running = await readLocalStatus(defaultPort);
  const holder = runningInstancePid(agenthubPaths(config.home).lockFile, context.system);
  const ours = holder !== null && running?.pid === holder;
  const port = ours ? defaultPort : (nextFreePort(defaultPort) ?? defaultPort);
  await storePort(agenthubPaths(config.home).portFile, port);
  return readConfig(context.env);
}

async function saveStartAtLogin(context: CliContext): Promise<boolean> {
  const { system, env } = context;
  if (system.platform === "win32")
    return (await run(context, windowsRunKeyCommands(system.self, env).add)) === 0;
  // With no user systemd, as in WSL or a container, a unit file would only break `agenthub start`.
  if ((await run(context, ["systemctl", "--user", "show-environment"])) !== 0) return false;
  const unitPath = systemdUnitPath(system.userHome);
  mkdirSync(dirname(unitPath), { recursive: true });
  // A re-install that fails keeps the unit that worked before.
  const before = existsSync(unitPath) ? readFileSync(unitPath, "utf8") : null;
  writeFileSync(unitPath, systemdUnit(system.self, env));
  const saved =
    (await run(context, ["systemctl", "--user", "daemon-reload"])) === 0 &&
    (await run(context, ["systemctl", "--user", "enable", systemdUnitName])) === 0;
  if (!saved) {
    if (before === null) rmSync(unitPath, { force: true });
    else writeFileSync(unitPath, before);
    return false;
  }
  // Linger keeps the user's services running after a sign-out. Agent Hub works without it.
  if ((await run(context, ["loginctl", "enable-linger"])) !== 0) context.out(say(context, "noLinger"));
  return true;
}

async function install(context: CliContext, config: AppConfig): Promise<number> {
  const chosen = await choosePort(context, config);
  const saved = await saveStartAtLogin(context);
  // An Agent Hub of another version, such as before an update, stops so the new program starts.
  // The same version keeps running, with its chats.
  const running = await readLocalStatus(chosen.port);
  if (running !== null && running.version !== context.build.version) {
    if ((await stopAgentHub(context, chosen)) === "failed") {
      context.err(sayLifecycle(context, "notStopped"));
      return exitCodes.crash;
    }
  }
  const code = reportStart(context, chosen, await startAgentHub(context, chosen), {
    done: "started",
    failed: "notStarted",
  });
  if (saved) context.out(say(context, "installed"));
  else context.err(say(context, "notSaved"));
  return saved ? code : exitCodes.crash;
}

// The entry goes first: a stop of the supervisor must not cut this command off before it.
async function remove(context: CliContext, config: AppConfig): Promise<number> {
  const { system, env } = context;
  let removed = true;
  if (system.platform === "win32") {
    const commands = windowsRunKeyCommands(system.self, env);
    const found = await run(context, commands.query);
    if (found === 0) removed = (await run(context, commands.remove)) === 0;
    else removed = found === regValueMissing;
  } else if (hasSystemdUnit(system.userHome)) {
    removed = (await run(context, ["systemctl", "--user", "disable", systemdUnitName])) === 0;
    rmSync(systemdUnitPath(system.userHome), { force: true });
    await run(context, ["systemctl", "--user", "daemon-reload"]);
  }
  const stopped = await stopAgentHub(context, config);
  if (!removed || stopped === "failed") {
    context.err(say(context, "notRemoved"));
    return exitCodes.crash;
  }
  context.out(say(context, "removed"));
  return exitCodes.clean;
}

async function isInstalled(context: CliContext): Promise<boolean> {
  const { system, env } = context;
  if (system.platform === "win32")
    return (await run(context, windowsRunKeyCommands(system.self, env).query)) === 0;
  return hasSystemdUnit(system.userHome);
}

export const command: Command = {
  name: "service",
  summary: "Start Agent Hub at sign-in, or stop that: agenthub service install, remove or status.",
  run: async (context) => {
    const config = readConfigOrSay(context);
    if (config === null) return exitCodes.badConfig;
    const [action] = context.argv;
    if (action === "install") return install(context, config);
    if (action === "remove") return remove(context, config);
    if (action === "status") {
      context.out(say(context, (await isInstalled(context)) ? "statusOn" : "statusOff"));
      return exitCodes.clean;
    }
    context.err(say(context, "usage"));
    return exitCodes.badConfig;
  },
};
