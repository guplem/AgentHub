// The start at sign-in on a Mac: a LaunchAgent, which is a file of the person that launchd reads.
// No administrator. launchd runs the supervisor, and starts it again after an update or a crash.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { servicePath } from "./autostart.ts";
import { exitCodes } from "./exit-codes.ts";

type Env = Readonly<Record<string, string | undefined>>;

const label = "com.triunitystudios.agenthub";
// Tells the supervisor that launchd starts it again.
export const launchdVariable = "AGENTHUB_LAUNCHD";

export function launchAgentPath(userHome: string): string {
  return join(userHome, "Library", "LaunchAgents", `${label}.plist`);
}

export function hasLaunchAgent(userHome: string): boolean {
  return existsSync(launchAgentPath(userHome));
}

export const plistText = (text: string): string =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

// Where the programs of a person are. A sign-in knows only the folders of the system.
const programFolders = (userHome: string): string[] => [
  `${userHome}/.local/bin`,
  "/opt/homebrew/bin",
  "/usr/local/bin",
  "/usr/bin",
  "/bin",
  "/usr/sbin",
  "/sbin",
];

// The PATH of the person, with those folders at its end.
export const programPath = (path: string, userHome: string): string =>
  servicePath([path, ...programFolders(userHome)].join(":"));

// The entry. It passes on what chooses the data home, the port and the language, so that the start at
// sign-in finds the same Agent Hub as the Terminal. `Interactive`: launchd slows other jobs down.
export function launchAgent(self: readonly string[], env: Env, userHome: string): string {
  const variables: [string, string][] = [
    [launchdVariable, "1"],
    ["PATH", programPath(env["PATH"] ?? "", userHome)],
  ];
  for (const name of ["AGENTHUB_HOME", "AGENTHUB_PORT", "AGENTHUB_LANG", "XDG_CONFIG_HOME", "LANG"]) {
    const value = env[name];
    if (value !== undefined && value !== "") variables.push([name, value]);
  }
  const words = [...self, "supervise"].map((word) => `    <string>${plistText(word)}</string>`);
  const pairs = variables.map(
    ([name, value]) => `    <key>${name}</key>\n    <string>${plistText(value)}</string>`,
  );
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>${label}</string>
  <key>ProgramArguments</key>
  <array>
${words.join("\n")}
  </array>
  <key>EnvironmentVariables</key>
  <dict>
${pairs.join("\n")}
  </dict>
  <key>RunAtLoad</key>
  <true/>
  <key>KeepAlive</key>
  <dict>
    <key>SuccessfulExit</key>
    <false/>
  </dict>
  <key>ExitTimeOut</key>
  <integer>30</integer>
  <key>ProcessType</key>
  <string>Interactive</string>
</dict>
</plist>
`;
}

// The commands for the session of the person who is signed in (`gui/<user id>`).
export function launchctlCommands(
  userHome: string,
  userId: number = process.getuid?.() ?? 0,
): {
  // Loads the entry, which also starts it.
  readonly load: string[];
  // Starts an entry that is loaded.
  readonly start: string[];
  readonly allow: string[];
  // Ends with 0 when the entry is switched off for this person.
  readonly isBlocked: string[];
  readonly unload: string[];
} {
  const session = `gui/${String(userId)}`;
  const job = `${session}/${label}`;
  return {
    load: ["launchctl", "bootstrap", session, launchAgentPath(userHome)],
    start: ["launchctl", "kickstart", job],
    allow: ["launchctl", "enable", job],
    isBlocked: [
      "sh",
      "-c",
      'launchctl print-disabled "$1" | grep -qE "\\"$2\\" => (disabled|true)"',
      "sh",
      session,
      label,
    ],
    unload: ["launchctl", "bootout", job],
  };
}

// launchd starts a job again after every code but 0. A start cannot fix wrong settings, a second
// Agent Hub or a taken port, so these end as if all went well.
export function launchdExitCode(code: number): number {
  const hopeless: readonly number[] = [exitCodes.badConfig, exitCodes.secondInstance, exitCodes.portTaken];
  return hopeless.includes(code) ? exitCodes.clean : code;
}
