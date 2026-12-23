import { isLockFresh, runningInstancePid } from "../../platform/instance-lock.ts";
import { localUrl, readLocalStatus } from "../../platform/local-server.ts";
import { isPortFree } from "../../platform/port.ts";
import { readStartProblem } from "../../platform/start-problem.ts";
import { systemLanguage, translate } from "../../platform/texts.ts";
import { agenthubPaths } from "../../state/paths.ts";
import { exitCodes } from "../../platform/exit-codes.ts";
import type { Command } from "../command.ts";
import { readConfigOrSay } from "../config-or-say.ts";
import { readOwnStatus } from "../lifecycle.ts";
import { messages } from "../messages/status.ts";

export const command: Command = {
  name: "status",
  summary: "Say whether Agent Hub runs, at which address, and whether an agent is busy.",
  run: async (context) => {
    const say = (key: keyof (typeof messages)["en"], values?: Record<string, string | number>): string =>
      `${translate(messages, systemLanguage(context.env), key, values)}\n`;
    const config = readConfigOrSay(context);
    if (config === null) return exitCodes.badConfig;
    const paths = agenthubPaths(config.home);
    const status = await readOwnStatus(context, config);
    if (status !== null) {
      context.out(say("running", { url: localUrl(status.port), version: status.version }));
      const activity = { idle: "idle", working: "working", needs_you: "needsYou" } as const;
      context.out(say(activity[status.activity]));
      return exitCodes.clean;
    }
    // A lock whose holder no longer touches it is left from a crash, even when its pid lives on.
    if (
      runningInstancePid(paths.lockFile, context.system) !== null &&
      isLockFresh(paths.lockFile, Date.now())
    ) {
      context.out(say("starting"));
      return exitCodes.clean;
    }
    const problem = readStartProblem(paths.startProblemFile);
    // The person may have closed the other program since. The Agent Hub of another person can have the
    // port before this one ever tried it.
    const taken = problem?.kind === "port_taken" && !isPortFree(problem.port) ? problem.port : null;
    const port = taken ?? ((await readLocalStatus(config.port)) === null ? null : config.port);
    if (port !== null) {
      context.out(say(config.portSource === "env" ? "portTakenEnv" : "portTaken", { port }));
      return exitCodes.crash;
    }
    context.out(say("stopped"));
    return exitCodes.crash;
  },
};
