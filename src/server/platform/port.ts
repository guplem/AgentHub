// The port rule of docs/product.md. The default is 7460. At install, when it is taken, Agent Hub
// picks the next free one and stores it. After that the port never changes by itself, because
// people bookmark the address: only the person changes it (`agenthub port`, or the tray).
import { readFileSync } from "node:fs";
import { z } from "zod";
import { writeFileAtomic } from "../state/files.ts";

export const defaultPort = 7460;
// How many ports after the first one a search tries.
const searchLength = 100;

const StoredPort = z.object({ port: z.number().int().min(1).max(65535) });

// True when Agent Hub could listen on the port now. It tries the same address as the server.
export function isPortFree(port: number): boolean {
  try {
    const probe = Bun.serve({ hostname: "127.0.0.1", port, reusePort: false, fetch: () => new Response("") });
    void probe.stop(true);
    return true;
  } catch {
    return false;
  }
}

// The first free port from `from` on, or null when none of the next ports is free.
export function nextFreePort(from: number, isFree: (port: number) => boolean = isPortFree): number | null {
  for (let port = from; port < from + searchLength && port <= 65535; port += 1) {
    if (isFree(port)) return port;
  }
  return null;
}

// The stored port, or null when none is stored or the file is broken.
export function readStoredPort(file: string): number | null {
  try {
    const parsed = StoredPort.safeParse(JSON.parse(readFileSync(file, "utf8")));
    return parsed.success ? parsed.data.port : null;
  } catch {
    return null;
  }
}

export async function storePort(file: string, port: number): Promise<void> {
  await writeFileAtomic(file, `${JSON.stringify(StoredPort.parse({ port }), null, 2)}\n`);
}
