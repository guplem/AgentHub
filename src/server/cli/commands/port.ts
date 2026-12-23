import { localUrl } from "../../platform/local-server.ts";
import { nextFreePort, storePort } from "../../platform/port.ts";
import { clearStartProblem } from "../../platform/start-problem.ts";
import { systemLanguage, translate } from "../../platform/texts.ts";
import { isPortOpen } from "../../profiles/store.ts";
import { agenthubPaths } from "../../state/paths.ts";
import { exitCodes } from "../../platform/exit-codes.ts";
import type { Command } from "../command.ts";
import { readConfigOrSay } from "../config-or-say.ts";
import { restartAgentHub } from "../lifecycle.ts";
import { messages } from "../messages/port.ts";
import { reportStart } from "../say-start.ts";

// Below 1024, Linux needs an administrator to listen.
const lowestPort = 1024;

export const command: Command = {
  name: "port",
  summary: "Show the port, or choose another one: agenthub port next, or agenthub port <number>.",
  run: async (context) => {
    const say = (key: keyof (typeof messages)["en"], values?: Record<string, string | number>): string =>
      `${translate(messages, systemLanguage(context.env), key, values)}\n`;
    const config = readConfigOrSay(context);
    if (config === null) return exitCodes.badConfig;
    const [choice] = context.argv;
    if (choice === undefined) {
      context.out(say("current", { port: config.port, url: localUrl(config.port) }));
      if (config.portSource === "env") context.out(say("fromEnv"));
      return exitCodes.clean;
    }
    if (config.portSource === "env") {
      context.err(say("fromEnv"));
      return exitCodes.badConfig;
    }
    let port: number;
    if (choice === "next") {
      const found = nextFreePort(config.port + 1, isPortOpen(agenthubPaths(config.home)));
      if (found === null) {
        context.err(say("noneFree", { port: config.port }));
        return exitCodes.crash;
      }
      port = found;
    } else {
      port = Number(choice);
      if (!Number.isInteger(port) || port < lowestPort || port > 65535) {
        context.err(say("usage"));
        return exitCodes.badConfig;
      }
      if (port !== config.port && !isPortOpen(agenthubPaths(config.home))(port)) {
        context.err(say("taken", { port }));
        return exitCodes.crash;
      }
    }
    if (port === config.port) {
      context.out(say("current", { port, url: localUrl(port) }));
      return exitCodes.clean;
    }
    const paths = agenthubPaths(config.home);
    await storePort(paths.portFile, port);
    clearStartProblem(paths.startProblemFile);
    context.out(say("saved", { port, url: localUrl(port) }));
    // A running Agent Hub still listens on the old port: it starts again there on the new one.
    // A stopped one starts now, since the person chose the port to use it.
    const result = await restartAgentHub(context, config);
    return reportStart(context, config, result.kind === "running" ? { ...result, already: false } : result, {
      done: "started",
      failed: "notStarted",
    });
  },
};
