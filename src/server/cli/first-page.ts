// The page that opens from the Start menu, the tray and `agenthub open`.
import { localUrl } from "../platform/local-server.ts";
import { readProfiles } from "../profiles/store.ts";
import { agenthubHome, agenthubPaths } from "../state/paths.ts";
import type { CliContext } from "./command.ts";

// Agent Hub itself, or the page that asks who is there, when several people share it.
export function firstPage({ env }: Pick<CliContext, "env">, port: number): string {
  const { main, others } = readProfiles(agenthubPaths(agenthubHome(env)));
  if (others.length > 0) return `${localUrl(port)}/who`;
  // The page then asks for the password, also when somebody typed it in this browser before.
  return main.password === null ? localUrl(port) : `${localUrl(port)}/enter`;
}
