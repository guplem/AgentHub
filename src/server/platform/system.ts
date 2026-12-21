// The parts of the system that the desktop code reads, as one seam, so a test can replace them.
import { isProcessAlive, readBootId } from "./instance-lock.ts";

export interface System {
  readonly platform: NodeJS.Platform;
  readonly pid: number;
  // This boot's id on Linux, else null.
  readonly bootId: string | null;
  readonly isProcessAlive: (pid: number) => boolean;
  readonly sleep: (ms: number) => Promise<void>;
}

export function realSystem(): System {
  return {
    platform: process.platform,
    pid: process.pid,
    bootId: readBootId(process.platform),
    isProcessAlive,
    sleep: (ms) => Bun.sleep(ms),
  };
}
