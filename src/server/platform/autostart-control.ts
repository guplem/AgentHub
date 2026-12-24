// Turns the start at sign-in on and off, for `agenthub service` and for the settings page. The
// entries themselves are in `autostart.ts`.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import {
  hasSystemdUnit,
  systemdUnit,
  systemdUnitName,
  systemdUnitPath,
  windowsBlockedCommands,
  windowsRunKeyCommands,
} from "./autostart.ts";
import { hasLaunchAgent, launchAgent, launchAgentPath, launchctlCommands } from "./launchd.ts";
import type { System } from "./system.ts";

type Env = Readonly<Record<string, string | undefined>>;

export interface Autostart {
  // Null where Agent Hub cannot start by itself, such as Linux with no user systemd.
  readonly isOn: () => Promise<boolean | null>;
  // `lingers` is false when Linux stops the user's programs after a sign-out.
  readonly turnOn: () => Promise<{ readonly saved: boolean; readonly lingers: boolean }>;
  // Agent Hub keeps running until the computer turns off. False when the entry could not go.
  readonly turnOff: () => Promise<boolean>;
}

// A step such as `reg` or `systemctl` must never hang the install or the page.
const stepTimeoutMs = 30_000;
// The result of a step that could not start or did not end in time: never a real exit code.
const noAnswer = -1;
// `reg query` ends with 1 when the value is not there.
const regValueMissing = 1;

export function autostartControl(system: System, env: Env): Autostart {
  const run = async (command: readonly string[]): Promise<number> => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const late = new Promise<number>((resolve) => {
      timer = setTimeout(resolve, stepTimeoutMs, noAnswer);
    });
    try {
      return await Promise.race([
        system.spawn(command, { detached: false, env }).catch(() => noAnswer),
        late,
      ]);
    } finally {
      // A timer that stays keeps the command line alive until it fires.
      clearTimeout(timer);
    }
  };
  const systemctl = (...words: readonly string[]): Promise<number> => run(["systemctl", "--user", ...words]);

  if (system.platform === "win32") {
    const commands = windowsRunKeyCommands(system.self, env);
    const blocked = windowsBlockedCommands();
    return {
      // The person can also switch it off in the settings of Windows.
      isOn: async () => (await run(commands.query)) === 0 && (await run(blocked.query)) !== 0,
      turnOn: async () => {
        const saved = (await run(commands.add)) === 0;
        // Ends with an error when there is nothing to take away.
        await run(blocked.remove);
        return { saved, lingers: true };
      },
      turnOff: async () => {
        const found = await run(commands.query);
        return found === 0 ? (await run(commands.remove)) === 0 : found === regValueMissing;
      },
    };
  }

  if (system.platform === "darwin") {
    const file = launchAgentPath(system.userHome);
    const commands = launchctlCommands(system.userHome);
    return {
      // The person can also switch it off in the settings of macOS.
      isOn: async () => hasLaunchAgent(system.userHome) && (await run(commands.isBlocked)) !== 0,
      turnOn: async () => {
        try {
          mkdirSync(dirname(file), { recursive: true });
          writeFileSync(file, launchAgent(system.self, env, system.userHome));
        } catch {
          return { saved: false, lingers: true };
        }
        await run(commands.allow);
        return { saved: true, lingers: true };
      },
      // An Agent Hub that launchd runs now stays loaded, so an update still starts again.
      turnOff: () => {
        try {
          rmSync(file, { force: true });
          return Promise.resolve(true);
        } catch {
          return Promise.resolve(false);
        }
      },
    };
  }

  const unitPath = systemdUnitPath(system.userHome);
  // With no user systemd, as in WSL or a container, a unit file would only break `agenthub start`.
  const hasSystemd = async (): Promise<boolean> => (await systemctl("show-environment")) === 0;
  return {
    isOn: async () => {
      if (!(await hasSystemd())) return null;
      return hasSystemdUnit(system.userHome) && (await systemctl("is-enabled", systemdUnitName)) === 0;
    },
    turnOn: async () => {
      if (!(await hasSystemd())) return { saved: false, lingers: true };
      mkdirSync(dirname(unitPath), { recursive: true });
      // A re-install that fails keeps the unit that worked before.
      const before = existsSync(unitPath) ? readFileSync(unitPath, "utf8") : null;
      writeFileSync(unitPath, systemdUnit(system.self, env));
      const saved =
        (await systemctl("daemon-reload")) === 0 && (await systemctl("enable", systemdUnitName)) === 0;
      if (!saved) {
        if (before === null) rmSync(unitPath, { force: true });
        else writeFileSync(unitPath, before);
        return { saved: false, lingers: true };
      }
      // Linger keeps the user's services running after a sign-out. Agent Hub works without it.
      return { saved: true, lingers: (await run(["loginctl", "enable-linger"])) === 0 };
    },
    // The unit file stays: a running Agent Hub needs it to start again after an update.
    turnOff: async () =>
      !hasSystemdUnit(system.userHome) || (await systemctl("disable", systemdUnitName)) === 0,
  };
}
