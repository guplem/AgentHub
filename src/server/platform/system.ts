// The parts of the system that the desktop code reads, as one seam, so a test can replace them.
import { selfCommand, systemSpawner, type Spawner } from "./background.ts";
import { homedir, userInfo } from "node:os";
import { isProcessAlive, readBootId } from "./instance-lock.ts";

export interface System {
  readonly platform: NodeJS.Platform;
  readonly pid: number;
  // This boot's id on Linux and macOS, else null.
  readonly bootId: string | null;
  readonly isProcessAlive: (pid: number) => boolean;
  readonly sleep: (ms: number) => Promise<void>;
  // The command that runs this same Agent Hub (`selfCommand`).
  readonly self: readonly string[];
  // Starts other programs, such as the hidden supervisor or the browser.
  readonly spawn: Spawner;
  // The home folder and the name of the person who runs Agent Hub.
  readonly userHome: string;
  readonly userName: string;
}

export function realSystem(): System {
  return {
    platform: process.platform,
    pid: process.pid,
    bootId: readBootId(process.platform),
    isProcessAlive,
    sleep: (ms) => Bun.sleep(ms),
    self: selfCommand(process.execPath, Bun.main),
    spawn: systemSpawner,
    userHome: homedir(),
    userName: userInfo().username,
  };
}
