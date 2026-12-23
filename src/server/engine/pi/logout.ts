// Signs out of every provider that pi has a login for, through the login command. Pi removes the
// logins from its own `auth.json`. An Anthropic login stays: Agent Hub never touches that one.
import { inTime } from "../../platform/in-time.ts";
import { loginCommandName } from "./extensions.ts";
import { commandRecord, commandsRequestId, hasLoginCommand } from "./login.ts";
import type { PiProcess, PiStarter } from "./process.ts";
import { withoutAnthropicLogin } from "./program.ts";

export interface PiLogoutOptions {
  readonly command: readonly string[];
  readonly start: PiStarter;
  readonly loginExtensionFile: () => string;
  readonly cwd: string;
  readonly environment: Readonly<Record<string, string>>;
}

function loggedIn(providers: unknown): string[] {
  if (!Array.isArray(providers)) return [];
  return providers.flatMap((item: unknown) => {
    const { id, loggedIn: has } = (item ?? {}) as { id?: unknown; loggedIn?: unknown };
    return has === true && typeof id === "string" && /^[\w.-]{1,100}$/.test(id) ? [id] : [];
  });
}

async function signOutOfAll(pi: PiProcess): Promise<void> {
  let left: string[] = [];
  pi.send({ id: commandsRequestId, type: "get_commands" });
  for await (const record of pi.records) {
    if (record["type"] === "response" && record["id"] === commandsRequestId) {
      // Without the command, pi would send these words to an AI.
      if (!hasLoginCommand(record["data"])) throw new Error("This pi is too old. Install it again.");
      pi.send({ type: "prompt", message: `/${loginCommandName} list` });
      continue;
    }
    const said = record["method"] === "notify" ? commandRecord(record) : null;
    if (said?.["type"] === "failed") throw new Error(String(said["message"]));
    if (said?.["type"] === "providers") left = loggedIn(said["providers"]);
    if (said?.["type"] !== "end") continue;
    const next = left.shift();
    if (next === undefined) return;
    pi.send({ type: "prompt", message: `/${loginCommandName} logout ${next}` });
  }
  const last = pi.stderrTail().trim().split("\n").at(-1) ?? "";
  throw new Error(last === "" ? "Pi ended before it signed out." : last);
}

export async function piLogout(options: PiLogoutOptions, limitMs = 30_000): Promise<void> {
  const pi = options.start(
    [...options.command, "--mode", "rpc", "--no-session", "-e", options.loginExtensionFile()],
    { cwd: options.cwd, environment: withoutAnthropicLogin(options.environment) },
  );
  try {
    const done = await inTime(
      signOutOfAll(pi).then(() => true),
      false,
      limitMs,
    );
    if (!done) throw new Error("Pi did not answer in time.");
  } finally {
    await pi.close(2_000);
  }
}
