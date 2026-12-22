// Keeps the computer from going to sleep while Agent Hub runs, so a phone can always reach the
// agents. The screen may still turn off. The helper ends by itself when Agent Hub ends, also after
// a crash, so a computer never stays awake for nothing.
// Windows: a hidden PowerShell asks SetThreadExecutionState for ES_CONTINUOUS | ES_SYSTEM_REQUIRED,
// which holds while its thread lives, and waits for Agent Hub's process. No administrator.
// macOS: caffeinate holds off the sleep of an idle Mac while Agent Hub's process runs.
// Linux: systemd-inhibit holds a sleep lock while `tail --pid` waits for Agent Hub's process.
import { windowsSystemRoot } from "./background.ts";

type Env = Readonly<Record<string, string | undefined>>;

// ES_CONTINUOUS (0x80000000) | ES_SYSTEM_REQUIRED (0x1), as a decimal: Windows PowerShell 5.1
// reads 0x80000001 as a negative Int32.
const windowsScript = `$ErrorActionPreference = 'Stop'
Add-Type -Namespace AgentHub -Name Power -MemberDefinition '[DllImport("kernel32.dll")] public static extern uint SetThreadExecutionState(uint esFlags);'
[void][AgentHub.Power]::SetThreadExecutionState([uint32]2147483649)
try { Wait-Process -Id ([int]$env:AGENTHUB_AWAKE_FOR) } catch { }
`;

// The command that keeps this computer awake while the process `pid` runs, or null where Agent
// Hub cannot do it, such as a Linux system with no systemd.
export function keepAwakeCommand(
  platform: NodeJS.Platform,
  env: Env,
  hasProgram: (name: string) => boolean,
): string[] | null {
  if (platform === "win32") {
    const encoded = Buffer.from(windowsScript, "utf16le").toString("base64");
    return [
      `${windowsSystemRoot(env)}\\System32\\WindowsPowerShell\\v1.0\\powershell.exe`,
      "-NoProfile",
      "-NonInteractive",
      "-WindowStyle",
      "Hidden",
      "-InputFormat",
      "None",
      "-EncodedCommand",
      encoded,
    ];
  }
  if (platform === "darwin" && hasProgram("caffeinate"))
    return ["sh", "-c", 'exec caffeinate -i -w "$AGENTHUB_AWAKE_FOR"'];
  if (platform === "linux" && hasProgram("systemd-inhibit") && hasProgram("tail")) {
    return [
      "systemd-inhibit",
      "--what=sleep",
      "--who=Agent Hub",
      "--why=Agent Hub keeps your agents reachable",
      "--mode=block",
      "sh",
      "-c",
      'exec tail --pid="$AGENTHUB_AWAKE_FOR" -f /dev/null',
    ];
  }
  return null;
}

export interface KeepAwake {
  readonly stop: () => void;
  // Settles when the helper ends, also by itself: a blocked PowerShell or a refused lock.
  readonly ended: Promise<void>;
}

export interface KeepAwakeStarter {
  // False where Agent Hub cannot keep this computer awake at all.
  readonly available: boolean;
  readonly start: (pid: number) => KeepAwake | null;
}

// Starts the helper, or returns null where it cannot run.
export function systemKeepAwake(env: Env): KeepAwakeStarter {
  const command = keepAwakeCommand(process.platform, env, (name) => Bun.which(name) !== null);
  return {
    available: command !== null,
    start: (pid) => {
      if (command === null) return null;
      try {
        const child = Bun.spawn(command, {
          env: { ...(env as Record<string, string>), AGENTHUB_AWAKE_FOR: String(pid) },
          stdin: "ignore",
          stdout: "ignore",
          stderr: "ignore",
          windowsHide: true,
        });
        child.unref();
        return {
          stop: () => {
            child.kill();
          },
          ended: child.exited.then(() => undefined),
        };
      } catch {
        return null;
      }
    },
  };
}
