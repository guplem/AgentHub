import { mkdirSync, rmSync, writeFileSync } from "node:fs";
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
import { readLocalStatus } from "../../platform/local-server.ts";
import { defaultPort, nextFreePort, storePort } from "../../platform/port.ts";
import { systemLanguage, translate } from "../../platform/texts.ts";
import { agenthubPaths } from "../../state/paths.ts";
import type { CliContext, Command } from "../command.ts";
import { readConfigOrSay } from "../config-or-say.ts";
import { startAgentHub, stopAgentHub } from "../lifecycle.ts";
import { messages } from "../messages/service.ts";
import { reportStart } from "../say-start.ts";

type Text = keyof (typeof messages)["en"];

function say(context: CliContext, key: Text, values?: Record<string, string | number>): string {
  return `${translate(messages, systemLanguage(context.env), key, values)}\n`;
}

function run(context: CliContext, command: readonly string[]): Promise<number> {
  return context.system.spawn(command, { detached: false, env: context.env }).catch(() => 1);
}

// The port rule of docs/product.md: at install, 7460, or the next free port when another program
// uses it. A stored port stays as it is, and so does an Agent Hub that already runs on 7460.
async function choosePort(context: CliContext, config: AppConfig): Promise<AppConfig> {
  if (config.portSource !== "default") return config;
  const running = await readLocalStatus(defaultPort);
  const port = running === null ? (nextFreePort(defaultPort) ?? defaultPort) : defaultPort;
  await storePort(agenthubPaths(config.home).portFile, port);
  return readConfig(context.env);
}

async function saveStartAtLogin(context: CliContext): Promise<boolean> {
  const { system, env } = context;
  if (system.platform === "win32")
    return (await run(context, windowsRunKeyCommands(system.self, env).add)) === 0;
  const unitPath = systemdUnitPath(env, system.userHome);
  mkdirSync(dirname(unitPath), { recursive: true });
  writeFileSync(unitPath, systemdUnit(system.self, env));
  if ((await run(context, ["systemctl", "--user", "daemon-reload"])) !== 0) return false;
  if ((await run(context, ["systemctl", "--user", "enable", systemdUnitName])) !== 0) return false;
  // Linger keeps the user's services running after a sign-out. Agent Hub works without it.
  if ((await run(context, ["loginctl", "enable-linger"])) !== 0) {
    context.out(say(context, "noLinger", { user: system.userName }));
  }
  return true;
}

async function install(context: CliContext, config: AppConfig): Promise<number> {
  const chosen = await choosePort(context, config);
  if (!(await saveStartAtLogin(context))) {
    context.err(say(context, "notSaved"));
    return exitCodes.crash;
  }
  context.out(say(context, "installed"));
  // A running Agent Hub may be an older program: it stops, and the new one starts.
  await stopAgentHub(context, chosen);
  return reportStart(context, chosen, await startAgentHub(context, chosen), {
    done: "started",
    failed: "notStarted",
  });
}

async function remove(context: CliContext, config: AppConfig): Promise<number> {
  const { system, env } = context;
  await stopAgentHub(context, config);
  if (system.platform === "win32") {
    const commands = windowsRunKeyCommands(system.self, env);
    if ((await run(context, commands.query)) === 0) await run(context, commands.remove);
  } else if (hasSystemdUnit(env, system.userHome)) {
    await run(context, ["systemctl", "--user", "disable", "--now", systemdUnitName]);
    rmSync(systemdUnitPath(env, system.userHome), { force: true });
    await run(context, ["systemctl", "--user", "daemon-reload"]);
  }
  context.out(say(context, "removed"));
  return exitCodes.clean;
}

async function isInstalled(context: CliContext): Promise<boolean> {
  const { system, env } = context;
  if (system.platform === "win32")
    return (await run(context, windowsRunKeyCommands(system.self, env).query)) === 0;
  return hasSystemdUnit(env, system.userHome);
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
      const on = await isInstalled(context);
      context.out(say(context, on ? "statusOn" : "statusOff"));
      return on ? exitCodes.clean : exitCodes.crash;
    }
    context.err(say(context, "usage"));
    return exitCodes.badConfig;
  },
};
