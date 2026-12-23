import { exitCodes } from "../../platform/exit-codes.ts";
import { localUrl, readLocalStatus } from "../../platform/local-server.ts";
import { releaseSource } from "../../platform/release-source.ts";
import { checkRelease, installRelease, isUpdate } from "../../platform/self-update.ts";
import { systemLanguage, translate } from "../../platform/texts.ts";
import { UpdatesStatus } from "../../../shared/updates.ts";
import type { CliContext, Command } from "../command.ts";
import { readConfigOrSay } from "../config-or-say.ts";
import { runsHere } from "../lifecycle.ts";
import { messages } from "../messages/update.ts";

// A slow line and a 100 MB download.
const followWaitMs = 15 * 60_000;
// The old version ends its work first, and the new one starts slowly the first time.
const restartWaits = 90;

type Text = keyof (typeof messages)["en"];

function say(context: CliContext, key: Text, values?: Record<string, string | number>): string {
  return `${translate(messages, systemLanguage(context.env), key, values)}\n`;
}

// Asks for the update, then follows it until it waits, restarts or ends: a download takes minutes.
// "updated" when the new version runs already.
async function followUpdate(
  context: CliContext,
  port: number,
): Promise<UpdatesStatus | { readonly updated: string } | null> {
  let before: string | null = null;
  const read = async (response: Response): Promise<UpdatesStatus | null> =>
    response.ok ? (UpdatesStatus.safeParse(await response.json()).data ?? null) : null;
  try {
    let status = await read(await fetch(`${localUrl(port)}/api/updates/now`, { method: "POST" }));
    before = status?.current ?? null;
    const deadline = Date.now() + followWaitMs;
    while (
      status !== null &&
      (status.phase === "checking" || status.phase === "installing") &&
      Date.now() < deadline
    ) {
      await context.system.sleep(1_000);
      status = await read(await fetch(`${localUrl(port)}/api/updates/status`));
    }
    return status;
  } catch {
    // It answered, and then went away: it starts the new version.
    return before === null ? null : comesBack(context, port, before);
  }
}

async function comesBack(
  context: CliContext,
  port: number,
  before: string,
): Promise<{ readonly updated: string } | null> {
  for (let wait = 0; wait < restartWaits; wait += 1) {
    await context.system.sleep(1_000);
    const now = await readLocalStatus(port, 2_000);
    if (now !== null && now.version !== before) return { updated: now.version };
  }
  return null;
}

// A running Agent Hub updates itself, so the update waits for its agents.
async function askRunning(context: CliContext, port: number): Promise<number> {
  const asked = Date.now();
  const status = await followUpdate(context, port);
  if (status === null) {
    context.err(say(context, "failedLater"));
    return exitCodes.crash;
  }
  if ("updated" in status) {
    context.out(say(context, "updated", { version: status.updated }));
    return exitCodes.clean;
  }
  const version = status.latest ?? status.current;
  if (status.unavailable !== null) {
    context.err(say(context, status.unavailable === "development" ? "development" : "noKey"));
    return exitCodes.crash;
  }
  if (
    status.phase === "idle" &&
    status.failingSince !== null &&
    status.lastCheckAt !== null &&
    Date.parse(status.lastCheckAt) >= asked - 1_000
  ) {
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
    if (!isUpdate(check, context.build.version, context.system.platform)) {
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
    if (await runsHere(context, config)) return askRunning(context, config.port);
    return updateHere(context);
  },
};
