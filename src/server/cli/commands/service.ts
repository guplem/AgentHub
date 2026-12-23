import { rmSync } from "node:fs";
import { readConfig, type AppConfig } from "../../config.ts";
import { stopSharing } from "../../features/remote/index.ts";
import { autostartControl, type Autostart } from "../../platform/autostart-control.ts";
import { hasSystemdUnit, systemdUnitPath } from "../../platform/autostart.ts";
import { exitCodes } from "../../platform/exit-codes.ts";
import { launchctlCommands } from "../../platform/launchd.ts";
import { runningInstancePid } from "../../platform/instance-lock.ts";
import { readLocalStatus } from "../../platform/local-server.ts";
import { defaultPort, nextFreePort, storePort } from "../../platform/port.ts";
import { systemLanguage, translate } from "../../platform/texts.ts";
import { agenthubPaths } from "../../state/paths.ts";
import type { CliContext, Command } from "../command.ts";
import { readConfigOrSay } from "../config-or-say.ts";
import { endLaunches } from "../launch.ts";
import { startAgentHub, stopAgentHub } from "../lifecycle.ts";
import { joinAppList, menuEntry } from "../menu-entry.ts";
import { messages } from "../messages/service.ts";
import { reportStart, sayLifecycle } from "../say-start.ts";

type Text = keyof (typeof messages)["en"];

function say(context: CliContext, key: Text, values?: Record<string, string | number>): string {
  return `${translate(messages, systemLanguage(context.env), key, values)}\n`;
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

const autostart = (context: CliContext): Autostart => autostartControl(context.system, context.env);

async function install(context: CliContext, config: AppConfig): Promise<number> {
  const chosen = await choosePort(context, config);
  const { saved, lingers } = await autostart(context).turnOn();
  if (!lingers) context.out(say(context, "noLinger"));
  // Agent Hub also works without these entries, and tries again at each start.
  await menuEntry(context)
    .ensure("install")
    .catch(() => undefined);
  await joinAppList(context).catch(() => undefined);
  // An Agent Hub of another version, such as before an update, stops so the new program starts.
  // The same version keeps running, with its chats.
  const running = await readLocalStatus(chosen.port);
  if (running !== null && running.version !== context.build.version) {
    if ((await stopAgentHub(context, chosen)) === "failed") {
      context.err(sayLifecycle(context, "notStopped"));
      return exitCodes.notStopped;
    }
  }
  const code = reportStart(context, chosen, await startAgentHub(context, chosen), {
    done: "started",
    failed: "notStarted",
  });
  if (saved) context.out(say(context, "installed"));
  else context.err(say(context, "notSaved"));
  return saved || code !== exitCodes.clean ? code : exitCodes.notSaved;
}

// The entry goes first: a stop of the supervisor must not cut this command off before it.
async function remove(context: CliContext, config: AppConfig): Promise<number> {
  const { system } = context;
  const removed = await autostart(context).turnOff();
  if (system.platform === "linux" && hasSystemdUnit(system.userHome)) {
    rmSync(systemdUnitPath(system.userHome), { force: true });
    await system
      .spawn(["systemctl", "--user", "daemon-reload"], { detached: false, env: context.env })
      .catch(() => 0);
  }
  const stopped = await stopAgentHub(context, config);
  // It fails when launchd never loaded the entry, which is as good.
  if (system.platform === "darwin")
    await system
      .spawn(launchctlCommands(system.userHome).unload, { detached: false, env: context.env })
      .catch(() => 0);
  // After the stop: a server that starts makes the entry.
  endLaunches(context.env);
  await stopSharing(config.home, context.env, system.platform);
  const entryGone = await menuEntry(context).remove();
  if (!removed || !entryGone || stopped === "failed") {
    context.err(say(context, "notRemoved"));
    return exitCodes.crash;
  }
  context.out(say(context, "removed"));
  return exitCodes.clean;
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
      context.out(
        say(
          context,
          ((await autostart(context).isOn()) ?? hasSystemdUnit(context.system.userHome))
            ? "statusOn"
            : "statusOff",
        ),
      );
      return exitCodes.clean;
    }
    context.err(say(context, "usage"));
    return exitCodes.badConfig;
  },
};
