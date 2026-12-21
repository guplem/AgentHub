import { defaultPort, readStoredPort } from "./platform/port.ts";
import { agenthubHome, agenthubPaths } from "./state/paths.ts";

export type Env = Readonly<Record<string, string | undefined>>;

export interface AppConfig {
  readonly home: string;
  readonly port: number;
  // Where the port comes from: AGENTHUB_PORT, the port stored at install, or the default.
  readonly portSource: "env" | "stored" | "default";
}

export class ConfigError extends Error {}

export function readConfig(env: Env): AppConfig {
  const home = agenthubHome(env);
  const raw = env["AGENTHUB_PORT"];
  if (raw === undefined || raw === "") {
    const stored = readStoredPort(agenthubPaths(home).portFile);
    return stored === null
      ? { home, port: defaultPort, portSource: "default" }
      : { home, port: stored, portSource: "stored" };
  }
  const port = Number(raw);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new ConfigError(`AGENTHUB_PORT must be a port number from 0 to 65535, not "${raw}".`);
  }
  return { home, port, portSource: "env" };
}
