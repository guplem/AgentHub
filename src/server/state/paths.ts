import { homedir } from "node:os";
import { join } from "node:path";

export interface AgentHubPaths {
  readonly home: string;
  readonly state: string;
  readonly stateFile: (name: string) => string;
  // Held by the one running server of this home (`src/server/platform/instance-lock.ts`).
  readonly lockFile: string;
  // The port that the install picked, or the person chose.
  readonly portFile: string;
  // Why the last start failed, such as a taken port.
  readonly startProblemFile: string;
  // The output of the server and the supervisor, which have no window.
  readonly logFile: string;
  // Held by the one supervisor of this home.
  readonly supervisorLockFile: string;
  // A stop or restart request for the supervisor (`platform/supervisor-request.ts`).
  readonly supervisorRequestFile: string;
}

type Env = Readonly<Record<string, string | undefined>>;

function set(value: string | undefined): value is string {
  return value !== undefined && value !== "";
}

// The data home: AGENTHUB_HOME, else the usual config folder of the system.
export function agenthubHome(
  env: Env,
  platform: NodeJS.Platform = process.platform,
  userHome: string = homedir(),
): string {
  if (set(env["AGENTHUB_HOME"])) return env["AGENTHUB_HOME"];
  if (platform === "win32") {
    const roaming = env["APPDATA"];
    return join(set(roaming) ? roaming : join(userHome, "AppData", "Roaming"), "AgentHub");
  }
  const config = env["XDG_CONFIG_HOME"];
  return join(set(config) ? config : join(userHome, ".config"), "agenthub");
}

export function agenthubPaths(home: string): AgentHubPaths {
  const state = join(home, "state");
  return {
    home,
    state,
    stateFile: (name) => join(state, `${name}.json`),
    lockFile: join(state, "instance.lock"),
    portFile: join(state, "port.json"),
    startProblemFile: join(state, "start-problem.json"),
    logFile: join(home, "logs", "agenthub.log"),
    supervisorLockFile: join(state, "supervisor.lock"),
    supervisorRequestFile: join(state, "supervisor-request.json"),
  };
}
