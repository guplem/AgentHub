import { localUrl, readLocalStatus, requestLocal } from "../../platform/local-server.ts";
import { isPortFree, nextFreePort, storePort } from "../../platform/port.ts";
import { clearStartProblem } from "../../platform/start-problem.ts";
import { systemLanguage, translate } from "../../platform/texts.ts";
import { agenthubPaths } from "../../state/paths.ts";
import type { Command } from "../command.ts";
import { readConfigOrSay } from "../config-or-say.ts";
import { messages } from "../messages/port.ts";

// Below 1024, Linux needs an administrator to listen.
const lowestPort = 1024;

export const command: Command = {
  name: "port",
  summary: "Show the port, or choose another one: agenthub port next, or agenthub port <number>.",
  run: async (context) => {
    const say = (key: keyof (typeof messages)["en"], values?: Record<string, string | number>): string =>
      `${translate(messages, systemLanguage(context.env), key, values)}\n`;
    const config = readConfigOrSay(context);
    if (config === null) return 2;
    const [choice] = context.argv;
    if (choice === undefined) {
      context.out(say("current", { port: config.port, url: localUrl(config.port) }));
      if (config.portSource === "env") context.out(say("fromEnv"));
      return 0;
    }
    if (config.portSource === "env") {
      context.err(say("fromEnv"));
      return 2;
    }
    let port: number;
    if (choice === "next") {
      const found = nextFreePort(config.port + 1);
      if (found === null) {
        context.err(say("noneFree", { port: config.port }));
        return 1;
      }
      port = found;
    } else {
      port = Number(choice);
      if (!Number.isInteger(port) || port < lowestPort || port > 65535) {
        context.err(say("usage"));
        return 2;
      }
      if (port !== config.port && !isPortFree(port)) {
        context.err(say("taken", { port }));
        return 1;
      }
    }
    if (port === config.port) {
      context.out(say("current", { port, url: localUrl(port) }));
      return 0;
    }
    const paths = agenthubPaths(config.home);
    await storePort(paths.portFile, port);
    clearStartProblem(paths.startProblemFile);
    context.out(say("saved", { port, url: localUrl(port) }));
    // A running Agent Hub still listens on the old port: ask it there to start again. With no
    // supervisor, nothing starts it again, so it only stops.
    const running = await readLocalStatus(config.port);
    if (running === null) context.out(say("startToUse"));
    else if (await requestLocal(config.port, running.supervised ? "restart" : "quit")) {
      context.out(say(running.supervised ? "restarting" : "stoppedForPort", { url: localUrl(port) }));
    } else context.out(say("startToUse"));
    return 0;
  },
};
