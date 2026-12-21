import { ConfigError, readConfig, type AppConfig } from "../config.ts";
import type { CliContext } from "./command.ts";

// The settings, or null after a plain message for the person, such as a bad AGENTHUB_PORT.
export function readConfigOrSay(context: CliContext): AppConfig | null {
  try {
    return readConfig(context.env);
  } catch (error) {
    if (!(error instanceof ConfigError)) throw error;
    context.err(`${error.message}\n`);
    return null;
  }
}
