// How Agent Hub starts itself with no window: the start at login and `agenthub start` both run
// `agenthub supervise` this way. Keep every lesson of Eva here.
import { existsSync } from "node:fs";

// The command that runs this same Agent Hub: the binary, or `bun src/server/main.ts` from the source.
export function selfCommand(execPath: string, main: string): string[] {
  return main.endsWith(".ts") ? [execPath, main] : [execPath];
}

// The program and arguments that run an `agenthub` command hidden on Windows. conhost.exe is a GUI
// program, so Windows opens no window for it, and `--headless` gives Agent Hub a console that
// nobody sees. Each part is quoted, so a path with spaces stays one argument.
export function windowsHiddenStart(
  self: readonly string[],
  systemRoot: string,
  name: "supervise" | "launch" = "supervise",
): { readonly program: string; readonly arguments: string } {
  const command = [...self.map((part) => `"${part}"`), name];
  return { program: `${systemRoot}\\System32\\conhost.exe`, arguments: ["--headless", ...command].join(" ") };
}

// Starts that command now. A child of Bun gets an empty input, and then `conhost --headless` stops
// at once. Start-Process gives it no input handle, as Windows does at login.
export function windowsStartNowCommand(self: readonly string[], systemRoot: string): string[] {
  const start = windowsHiddenStart(self, systemRoot);
  const quoted = (text: string): string => `'${text.replaceAll("'", "''")}'`;
  return [
    `${systemRoot}\\System32\\WindowsPowerShell\\v1.0\\powershell.exe`,
    "-NoProfile",
    "-NonInteractive",
    "-WindowStyle",
    "Hidden",
    "-Command",
    `Start-Process -FilePath ${quoted(start.program)} -ArgumentList ${quoted(start.arguments)} -WindowStyle Hidden -ErrorAction Stop`,
  ];
}

export function windowsSystemRoot(env: Readonly<Record<string, string | undefined>>): string {
  const root = env["SystemRoot"] ?? env["SYSTEMROOT"];
  return root !== undefined && root !== "" && existsSync(root) ? root : "C:\\Windows";
}

export interface SpawnOptions {
  readonly detached: boolean;
  readonly env: Readonly<Record<string, string | undefined>>;
}

export type Spawner = (command: readonly string[], options: SpawnOptions) => Promise<number>;

// Starts a command and waits for it, or, detached, leaves it running on its own with no output.
export const systemSpawner: Spawner = async (command, { detached, env }) => {
  const child = Bun.spawn([...command], {
    env: Object.fromEntries(
      Object.entries(env).filter((entry): entry is [string, string] => entry[1] !== undefined),
    ),
    stdin: "ignore",
    stdout: "ignore",
    stderr: "ignore",
    // Its own session on Linux, so a closed terminal does not stop it.
    detached,
    windowsHide: true,
  });
  if (!detached) return child.exited;
  child.unref();
  return 0;
};

// Starts `agenthub supervise` in the background, with no window. Resolves once it was launched.
export async function startSupervisorInBackground(
  self: readonly string[],
  platform: NodeJS.Platform,
  env: Readonly<Record<string, string | undefined>>,
  spawn: Spawner = systemSpawner,
): Promise<boolean> {
  if (platform === "win32") {
    return (
      (await spawn(windowsStartNowCommand(self, windowsSystemRoot(env)), { detached: false, env })) === 0
    );
  }
  return (await spawn([...self, "supervise"], { detached: true, env })) === 0;
}
