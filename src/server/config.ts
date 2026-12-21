import { agenthubHome } from "./state/paths.ts";

export type Env = Readonly<Record<string, string | undefined>>;

export interface AppConfig {
  readonly home: string;
  readonly port: number;
}

export const defaultPort = 7460;

export class ConfigError extends Error {}

export function readConfig(env: Env): AppConfig {
  const raw = env["AGENTHUB_PORT"];
  const port = raw === undefined || raw === "" ? defaultPort : Number(raw);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new ConfigError(`AGENTHUB_PORT must be a port number from 0 to 65535, not "${raw ?? ""}".`);
  }
  return { home: agenthubHome(env), port };
}
