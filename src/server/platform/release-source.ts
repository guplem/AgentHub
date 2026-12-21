// Where updates come from: the latest public release of guplem/AgentHub on GitHub, or, for tests,
// a local folder with the same files (AGENTHUB_RELEASE_DIR). Only with a local folder may
// AGENTHUB_RELEASE_PUBLIC_KEY replace the built-in key: a person who can write both already runs
// programs as this user, so it opens nothing new, and the GitHub path always uses the built-in key.
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { releasePublicKey } from "./release-key.ts";

type Env = Readonly<Record<string, string | undefined>>;

export const latestReleaseUrl = "https://github.com/guplem/AgentHub/releases/latest/download";

// A slow line, a 100 MB file.
const downloadTimeoutMs = 10 * 60_000;

export class UpdateError extends Error {
  constructor(
    readonly reason: "offline" | "unsigned" | "unverified" | "no_build" | "not_starting" | "not_replaced",
    message: string,
  ) {
    super(message);
  }
}

export interface ReleaseSource {
  // The bytes of one file of the latest release.
  readonly fetch: (name: string) => Promise<Uint8Array>;
  // The key that must have signed SHA256SUMS, or null when Agent Hub has none yet.
  readonly publicKey: string | null;
}

function set(value: string | undefined): value is string {
  return value !== undefined && value !== "";
}

export function releaseSource(env: Env): ReleaseSource {
  const folder = env["AGENTHUB_RELEASE_DIR"];
  if (set(folder)) {
    const key = env["AGENTHUB_RELEASE_PUBLIC_KEY"];
    return {
      publicKey: set(key) ? key : releasePublicKey,
      fetch: async (name) => {
        try {
          return new Uint8Array(await readFile(join(folder, name)));
        } catch {
          throw new UpdateError("offline", `${name} is not in the release folder.`);
        }
      },
    };
  }
  return {
    publicKey: releasePublicKey,
    fetch: async (name) => {
      let response: Response;
      try {
        response = await fetch(`${latestReleaseUrl}/${name}`, {
          signal: AbortSignal.timeout(downloadTimeoutMs),
        });
      } catch {
        throw new UpdateError("offline", `${name} could not be downloaded.`);
      }
      if (!response.ok)
        throw new UpdateError("offline", `${name} could not be downloaded (${String(response.status)}).`);
      try {
        return new Uint8Array(await response.arrayBuffer());
      } catch {
        throw new UpdateError("offline", `${name} could not be downloaded.`);
      }
    },
  };
}
