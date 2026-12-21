import { exitCodes } from "../../platform/exit-codes.ts";
import { localUrl, readLocalStatus } from "../../platform/local-server.ts";
import { releaseSource } from "../../platform/release-source.ts";
import { checkRelease, installRelease, isUpdate } from "../../platform/self-update.ts";
import { systemLanguage, translate } from "../../platform/texts.ts";
import { UpdatesStatus } from "../../../shared/updates.ts";
import type { CliContext, Command } from "../command.ts";
import { readConfigOrSay } from "../config-or-say.ts";
import { messages } from "../messages/update.ts";

type Text = keyof (typeof messages)["en"];

function say(context: CliContext, key: Text, values?: Record<string, string | number>): string {
  return `${translate(messages, systemLanguage(context.env), key, values)}\n`;
}

// A running Agent Hub updates itself, so the update waits for its agents.
async function askRunning(context: CliContext, port: number): Promise<number> {
  const response = await fetch(`${localUrl(port)}/api/updates/now`, { method: "POST" });
  const status = UpdatesStatus.parse(await response.json());
  const version = status.latest ?? status.current;
  if (status.unavailable !== null) {
    context.err(say(context, status.unavailable === "development" ? "development" : "noKey"));
    return exitCodes.crash;
  }
  if (status.failingSince !== null) {
    context.err(say(context, "failedLater"));
    return exitCodes.crash;
  }
  const key: Text =
    status.phase === "restarting"
      ? "restarting"
      : status.phase === "waiting"
        ? "waiting"
        : status.phase === "restart_needed"
          ? "restartNeeded"
          : "upToDate";
  context.out(say(context, key, { version }));
  return exitCodes.clean;
}

// A stopped Agent Hub: the command replaces the program file itself.
async function updateHere(context: CliContext): Promise<number> {
  const [program] = context.system.self;
  if (context.build.version.endsWith("-dev") || context.system.self.length !== 1 || program === undefined) {
    context.err(say(context, "development"));
    return exitCodes.crash;
  }
  const source = releaseSource(context.env);
  if (source.publicKey === null) {
    context.err(say(context, "noKey"));
    return exitCodes.crash;
  }
  try {
    const check = await checkRelease(source);
    if (!isUpdate(check, context.build.version)) {
      context.out(say(context, "upToDate", { version: context.build.version }));
      return exitCodes.clean;
    }
    await installRelease(source, check, {
      executablePath: program,
      platform: context.system.platform,
      arch: process.arch,
    });
    context.out(say(context, "updated", { version: check.version }));
    return exitCodes.clean;
  } catch (error) {
    context.err(say(context, "failed", { reason: error instanceof Error ? error.message : String(error) }));
    return exitCodes.crash;
  }
}

export const command: Command = {
  name: "update",
  summary: "Install the newest version of Agent Hub now.",
  run: async (context) => {
    const config = readConfigOrSay(context);
    if (config === null) return exitCodes.badConfig;
    context.out(say(context, "checking"));
    if ((await readLocalStatus(config.port)) !== null) return askRunning(context, config.port);
    return updateHere(context);
  },
};
