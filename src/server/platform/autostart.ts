// The start at login, with no window and no administrator rights, from Eva
// (`src/frontends/cli/service.ts`). Windows: a value under the user's Run key that runs the
// supervisor through a headless conhost. Linux: a systemd user unit that runs the supervisor.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { windowsHiddenStart, windowsSystemRoot } from "./background.ts";

type Env = Readonly<Record<string, string | undefined>>;

// Windows runs each value of this key at the user's login. A normal user may write it.
export const windowsRunKey = "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run";
export const windowsRunValue = "AgentHub";
export const systemdUnitName = "agenthub.service";

export function windowsRunKeyCommands(
  self: readonly string[],
  env: Env,
): { readonly add: string[]; readonly query: string[]; readonly remove: string[] } {
  const start = windowsHiddenStart(self, windowsSystemRoot(env));
  const line = `"${start.program}" ${start.arguments}`;
  return {
    add: ["reg", "add", windowsRunKey, "/v", windowsRunValue, "/t", "REG_SZ", "/d", line, "/f"],
    query: ["reg", "query", windowsRunKey, "/v", windowsRunValue],
    remove: ["reg", "delete", windowsRunKey, "/v", windowsRunValue, "/f"],
  };
}

// Windows keeps here what the person turned off in its settings or in the Task Manager. An odd first
// byte means off, and the Run value stays.
const approvedKey = "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\Run";

// `query` ends with 0 when the entry is off. No word holds a space or a quote, which `cmd` reads its own way.
export const windowsBlockedCommands = (
  key: string = approvedKey,
): { readonly query: string[]; readonly remove: string[] } => ({
  query: [
    ...["cmd", "/d", "/c", "reg", "query", key, "/v", windowsRunValue],
    ...["|", "findstr", "/r", "REG_BINARY....0[13579]"],
  ],
  remove: ["reg", "delete", key, "/v", windowsRunValue, "/f"],
});

// Always under ~/.config: the user systemd reads its own environment, not the shell's
// XDG_CONFIG_HOME, and would not find the unit elsewhere.
export function systemdUnitPath(userHome: string): string {
  return join(userHome, ".config", "systemd", "user", systemdUnitName);
}

export function hasSystemdUnit(userHome: string): boolean {
  return existsSync(systemdUnitPath(userHome));
}

// The PATH for the unit, without the folders that `bun run` adds for one run only.
export function servicePath(path: string): string {
  return path
    .split(":")
    .filter((folder) => folder !== "" && !/bun-node-|node_modules/.test(folder))
    .filter((folder, index, folders) => folders.indexOf(folder) === index)
    .join(":");
}

// One value of a unit file in double quotes. systemd splits `ExecStart=` and `Environment=` at
// white space, and `%` starts a specifier in both; `$` starts a variable only in a command line.
export function systemdQuoted(text: string, place: "command" | "environment"): string {
  const escaped = text.replaceAll("\\", "\\\\").replaceAll('"', '\\"').replaceAll("%", "%%");
  return `"${place === "command" ? escaped.replaceAll("$", "$$$$") : escaped}"`;
}

// The unit. It passes on the variables that choose the data home, the port and the language, so
// the service finds the same Agent Hub as the terminal. Codes 2, 3 and 5 never restart: a restart
// cannot fix bad settings, a second instance or a taken port.
export function systemdUnit(self: readonly string[], env: Env): string {
  const command = [...self, "supervise"].map((word) => systemdQuoted(word, "command")).join(" ");
  const path = servicePath(env["PATH"] ?? "");
  // AGENTHUB_SYSTEMD tells the supervisor that systemd starts it again: INVOCATION_ID would not
  // do, because some desktops pass it on to every terminal.
  const variables = ["AGENTHUB_SYSTEMD=1", `PATH=${path === "" ? "/usr/local/bin:/usr/bin:/bin" : path}`];
  for (const name of ["AGENTHUB_HOME", "AGENTHUB_PORT", "AGENTHUB_LANG", "XDG_CONFIG_HOME", "LANG"]) {
    const value = env[name];
    if (value !== undefined && value !== "") variables.push(`${name}=${value}`);
  }
  return `[Unit]
Description=Agent Hub

[Service]
ExecStart=${command}
${variables.map((variable) => `Environment=${systemdQuoted(variable, "environment")}`).join("\n")}
Restart=on-failure
RestartSec=5
RestartPreventExitStatus=2 3 5

[Install]
WantedBy=default.target
`;
}
