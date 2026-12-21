// Tells the person how a start ended, in plain words.
import type { AppConfig } from "../config.ts";
import { exitCodes } from "../platform/exit-codes.ts";
import { localUrl } from "../platform/local-server.ts";
import { systemLanguage, translate } from "../platform/texts.ts";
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

// Prints the end of a start and returns the exit code: clean, port taken or crash.
export function reportStart(
  context: CliContext,
  config: AppConfig,
  result: StartResult,
  texts: { readonly done: LifecycleText; readonly failed: LifecycleText },
): number {
  if (result.kind === "running") {
    const url = localUrl(result.status.port);
    context.out(sayLifecycle(context, result.already ? "alreadyRunning" : texts.done, { url }));
    return exitCodes.clean;
  }
  if (result.kind === "port_taken") {
    const key = config.portSource === "env" ? "portTakenEnv" : "portTaken";
    context.err(sayLifecycle(context, key, { port: result.port }));
    return exitCodes.portTaken;
  }
  context.err(sayLifecycle(context, texts.failed));
  return exitCodes.crash;
}
