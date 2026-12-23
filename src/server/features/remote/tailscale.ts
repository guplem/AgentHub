// What Tailscale says about this computer, and `tailscale serve`, which publishes the app inside
// the person's own tailnet only, never on the internet (no Funnel). Adapted from Eva
// (`guplem/eva`, `src/core/remote-access/tailscale.ts`). Keep this thin: the owner tests it on a
// real computer, and the tests run against the scripted fake.
import { win32 } from "node:path";
import { CommandMissingError, type RunCommand } from "../../platform/command.ts";

export interface TailscaleFacts {
  // This computer's name in the tailnet, such as `home-pc.tail1234.ts.net`.
  readonly hostName: string;
  readonly ownerLogin: string | null;
  readonly httpsEnabled: boolean;
}

export type TailscaleState =
  | { readonly kind: "missing" }
  | { readonly kind: "stopped"; readonly detail: string }
  | { readonly kind: "needs_login"; readonly loginUrl: string | null }
  | { readonly kind: "running"; readonly facts: TailscaleFacts };

// A cause that the page explains with its own text.
export type TailscaleHint = "operator" | "account";

export interface PublishResult {
  readonly ok: boolean;
  // The page that turns HTTPS on, when Tailscale asks for it.
  readonly link: string | null;
  readonly problem: string | null;
  readonly hint: TailscaleHint | null;
}

// What the watcher needs from Tailscale. The real one runs the program; the fake is scripted.
export interface TailscaleClient {
  read(): Promise<TailscaleState>;
  // Publishes http://127.0.0.1:<port> at https://<name>:<port> in the tailnet.
  serve(port: number): Promise<PublishResult>;
  // Takes the address of a port away. Tailscale keeps it for good otherwise. Never throws.
  unserve(port: number): Promise<void>;
  // Asks for a fresh sign-in link.
  signIn(): Promise<{
    readonly link: string | null;
    readonly problem: string | null;
    readonly hint: TailscaleHint | null;
  }>;
}

const timeoutMs = 10_000;
const signInWaitSeconds = 15;
export const enableHttpsPage = "https://login.tailscale.com/admin/dns";
const loginLinkPattern = /https:\/\/login\.tailscale\.com\/\S+/;
const wholeLoginLinkPattern = /^https:\/\/login\.tailscale\.com\/\S+$/;

const macPrograms = [
  "/usr/local/bin/tailscale",
  "/opt/homebrew/bin/tailscale",
  "/Applications/Tailscale.app/Contents/MacOS/Tailscale",
];

// The program. A service's PATH may miss it on Windows, so the installer's place comes next.
export function findTailscale(input: {
  readonly platform: NodeJS.Platform;
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly exists: (path: string) => boolean;
  readonly which: (name: string) => string | null;
}): string {
  const onPath = input.which("tailscale");
  if (onPath !== null) return onPath;
  if (input.platform === "win32") {
    const programFiles = input.env["ProgramFiles"] ?? input.env["PROGRAMFILES"] ?? "C:\\Program Files";
    const installed = win32.join(programFiles, "Tailscale", "tailscale.exe");
    if (input.exists(installed)) return installed;
  }
  // Both apps of a Mac hold the program inside. The one of the website can also put a short way to it.
  if (input.platform === "darwin") return macPrograms.find((path) => input.exists(path)) ?? "tailscale";
  return "tailscale";
}

// On Linux, a Tailscale that runs as root refuses a normal user until that user is its operator.
// Elsewhere, it serves only the account of the computer that uses it.
function hintOf(text: string, platform: NodeJS.Platform): TailscaleHint | null {
  if (!/access denied|--operator/i.test(text)) return null;
  return platform === "linux" ? "operator" : "account";
}

function firstLine(text: string): string {
  return (
    text
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find((line) => line.length > 0) ?? ""
  );
}

// Reads `tailscale status --json`. A bad answer means a Tailscale that does not run.
export function parseStatus(stdout: string): TailscaleState {
  let parsed: unknown;
  try {
    parsed = JSON.parse(stdout);
  } catch {
    parsed = null;
  }
  if (typeof parsed !== "object" || parsed === null)
    return { kind: "stopped", detail: "tailscale status gave no JSON" };
  const status = parsed as {
    BackendState?: unknown;
    AuthURL?: unknown;
    CertDomains?: unknown;
    Self?: { DNSName?: unknown; UserID?: unknown };
    User?: Record<string, { LoginName?: unknown } | undefined>;
  };
  const backend = status.BackendState;
  if (backend === "NeedsLogin") {
    // Only Tailscale's own page: the link lets anyone who opens it take this computer.
    const link = status.AuthURL;
    return {
      kind: "needs_login",
      loginUrl: typeof link === "string" && wholeLoginLinkPattern.test(link) ? link : null,
    };
  }
  if (backend === "Stopped") return { kind: "stopped", detail: "Tailscale is turned off." };
  const name = status.Self?.DNSName;
  if (backend !== "Running" || typeof name !== "string" || name.length < 2)
    return {
      kind: "stopped",
      detail: `Tailscale is ${typeof backend === "string" ? backend : "not ready"}.`,
    };
  const owner = status.User?.[String(status.Self?.UserID)]?.LoginName;
  return {
    kind: "running",
    facts: {
      hostName: name.replace(/\.$/, ""),
      ownerLogin: typeof owner === "string" ? owner : null,
      httpsEnabled: Array.isArray(status.CertDomains) && status.CertDomains.length > 0,
    },
  };
}

// The command that publishes the app. HTTP mode only: it adds the proxy headers that tell a
// phone from the computer. Never `--tcp`, never `funnel`.
export function serveCommand(program: string, port: number): string[] {
  return [program, "serve", "--bg", `--https=${String(port)}`, `http://127.0.0.1:${String(port)}`];
}

export function tailnetAddress(hostName: string, port: number): string {
  return port === 443 ? `https://${hostName}` : `https://${hostName}:${String(port)}`;
}

export function realTailscale(
  run: RunCommand,
  program: () => string,
  platform: NodeJS.Platform = process.platform,
): TailscaleClient {
  // The app of a Mac opens its window without this.
  const env = platform === "darwin" ? { env: { ...process.env, TAILSCALE_BE_CLI: "1" } } : {};
  const output = async (
    args: readonly string[],
    ms = timeoutMs,
  ): Promise<{ code: number | null; text: string }> => {
    try {
      const result = await run([program(), ...args], { timeoutMs: ms, ...env });
      return { code: result.exitCode, text: `${result.stdout}\n${result.stderr}` };
    } catch (error) {
      return { code: null, text: error instanceof Error ? error.message : String(error) };
    }
  };
  return {
    read: async () => {
      try {
        const result = await run([program(), "status", "--json"], { timeoutMs, ...env });
        if (result.exitCode !== 0 && result.stdout.trim() === "")
          return { kind: "stopped", detail: firstLine(result.stderr) };
        return parseStatus(result.stdout);
      } catch (error) {
        if (error instanceof CommandMissingError) return { kind: "missing" };
        return { kind: "stopped", detail: error instanceof Error ? error.message : String(error) };
      }
    },
    serve: async (port) => {
      const result = await output(serveCommand(program(), port).slice(1));
      if (result.code === 0) return { ok: true, link: null, problem: null, hint: null };
      // A new tailnet must turn HTTPS on once; Tailscale prints the page that does it.
      const link = loginLinkPattern.exec(result.text)?.[0] ?? null;
      return {
        ok: false,
        link,
        problem: link === null ? firstLine(result.text) : null,
        hint: hintOf(result.text, platform),
      };
    },
    unserve: async (port) => {
      await output(["serve", `--https=${String(port)}`, "off"]);
    },
    signIn: async () => {
      // `login`, not `up`: `up` refuses when the saved settings differ from its defaults.
      const result = await output(
        ["login", `--timeout=${String(signInWaitSeconds)}s`],
        (signInWaitSeconds + 15) * 1000,
      );
      const link = loginLinkPattern.exec(result.text)?.[0] ?? null;
      if (link !== null || result.code === 0) return { link, problem: null, hint: null };
      return { link: null, problem: firstLine(result.text), hint: hintOf(result.text, platform) };
    },
  };
}

// Tailscale refuses one of two changes at the same moment, and each profile publishes its own address.
export function oneAtATime(client: TailscaleClient): TailscaleClient {
  let last: Promise<unknown> = Promise.resolve();
  const inTurn = <T>(work: () => Promise<T>): Promise<T> => {
    const next = last.then(work);
    last = next.catch(() => undefined);
    return next;
  };
  return {
    read: () => client.read(),
    serve: (port) => inTurn(() => client.serve(port)),
    unserve: (port) => inTurn(() => client.unserve(port)),
    signIn: () => client.signIn(),
  };
}
