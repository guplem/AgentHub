// Keeps the GitHub token. The system's own password store (Windows Credential Manager, or the keyring
// of Linux) holds it. A Mac, and a Linux with no keyring, get a file in Agent Hub's data that only this user can
// read. No backup copies that folder.
import { chmod, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { AgentHubPaths } from "../../../state/paths.ts";

export interface TokenStore {
  readonly read: () => Promise<string | null>;
  readonly write: (token: string) => Promise<void>;
  readonly remove: () => Promise<void>;
}

// The part of `Bun.secrets` that this file needs. A test gives its own.
export interface PasswordStore {
  readonly get: (options: { service: string; name: string }) => Promise<string | null>;
  readonly set: (options: { service: string; name: string; value: string }) => Promise<void>;
  readonly delete: (options: { service: string; name: string }) => Promise<boolean>;
}

export function tokenStore(paths: AgentHubPaths, passwords: PasswordStore | null): TokenStore {
  // One entry per data home, so a second home never takes the login of the first.
  const entry = { service: "agenthub", name: `github ${paths.home}` };
  const file = join(paths.state, "backups.github-token");
  return {
    read: async () => {
      const kept = await passwords?.get(entry).catch(() => null);
      if (typeof kept === "string" && kept !== "") return kept;
      const text = await readFile(file, "utf8").catch(() => "");
      return text === "" ? null : text;
    },
    write: async (token) => {
      try {
        if (passwords !== null) {
          await passwords.set({ ...entry, value: token });
          await rm(file, { force: true });
          return;
        }
      } catch {
        // No keyring on this computer: the file takes it.
      }
      await mkdir(paths.state, { recursive: true });
      await rm(file, { force: true });
      await writeFile(file, token, { mode: 0o600, flag: "wx" });
      await chmod(file, 0o600);
    },
    remove: async () => {
      await passwords?.delete(entry).catch(() => false);
      await rm(file, { force: true });
    },
  };
}
