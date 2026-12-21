// Tells the person how a start ended, in plain words.
import { localUrl } from "../platform/local-server.ts";
import { systemLanguage, translate } from "../platform/texts.ts";
import { agenthubPaths } from "../state/paths.ts";
import type { AppConfig } from "../config.ts";
import type { CliContext } from "./command.ts";
import type { StartResult } from "./lifecycle.ts";
import { messages } from "./messages/lifecycle.ts";

export type LifecycleText = keyof (typeof messages)["en"];

export function sayLifecycle(
  context: CliContext,
  key: LifecycleText,
  values?: Record<string, string | number>,
): string {
  return `${translate(messages, systemLanguage(context.env), key, values)}\n`;
}

// Prints the end of a start and returns the exit code: 0 running, 5 port taken, 1 failed.
export function reportStart(
  context: CliContext,
  config: AppConfig,
  result: StartResult,
  done: LifecycleText,
): number {
  if (result.kind === "running") {
    const url = localUrl(result.status.port);
    context.out(sayLifecycle(context, result.already ? "alreadyRunning" : done, { url }));
    return 0;
  }
  if (result.kind === "port_taken") {
    context.err(sayLifecycle(context, "portTaken", { port: result.port }));
    return 5;
  }
  context.err(sayLifecycle(context, "notStarted", { log: agenthubPaths(config.home).logFile }));
  return 1;
}
