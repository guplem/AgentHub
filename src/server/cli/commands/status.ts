import { readConfig } from "../../config.ts";
import { runningInstancePid } from "../../platform/instance-lock.ts";
import { localUrl, readLocalStatus } from "../../platform/local-server.ts";
import { readStartProblem } from "../../platform/start-problem.ts";
import { systemLanguage, translate } from "../../platform/texts.ts";
import { agenthubPaths } from "../../state/paths.ts";
import type { Command } from "../command.ts";
import { messages } from "../messages/status.ts";

export const command: Command = {
  name: "status",
  summary: "Say whether Agent Hub runs, at which address, and whether an agent is busy.",
  run: async (context) => {
    const say = (key: keyof (typeof messages)["en"], values?: Record<string, string | number>): string =>
      `${translate(messages, systemLanguage(context.env), key, values)}\n`;
    const config = readConfig(context.env);
    const paths = agenthubPaths(config.home);
    const status = await readLocalStatus(config.port);
    if (status !== null) {
      context.out(say("running", { url: localUrl(status.port), version: status.version }));
      context.out(
        say(
          status.activity === "needs_you" ? "needsYou" : status.activity === "working" ? "working" : "idle",
        ),
      );
      return 0;
    }
    if (runningInstancePid(paths.lockFile, context.system) !== null) {
      context.out(say("starting"));
      return 0;
    }
    const problem = readStartProblem(paths.startProblemFile);
    if (problem?.kind === "port_taken") {
      context.out(say("portTaken", { port: problem.port }));
      return 1;
    }
    context.out(say("stopped"));
    return 1;
  },
};
