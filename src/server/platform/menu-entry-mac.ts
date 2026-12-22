// The "Agent Hub" app of a Mac, which Spotlight and Launchpad find. It holds no program: a script of a
// few lines runs the installed one, so an update needs no new app. Made on this Mac, so macOS asks
// nothing about where it came from.
import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { writeFileAtomic } from "../state/files.ts";
import type { RunCommand } from "./command.ts";

export const macApp = (userHome: string): string => join(userHome, "Applications", "Agent Hub.app");

const scriptOf = (app: string): string => join(app, "Contents", "MacOS", "agenthub-launch");

// LSUIElement: no icon in the Dock for the moment that the script takes. LSArchitecturePriority: an
// Apple chip would else offer to install Rosetta, because a script names no chip.
const about = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleExecutable</key><string>agenthub-launch</string>
  <key>CFBundleIconFile</key><string>agenthub</string>
  <key>CFBundleIdentifier</key><string>com.triunitystudios.agenthub.app</string>
  <key>CFBundleName</key><string>Agent Hub</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>1.0</string>
  <key>LSUIElement</key><true/>
  <key>LSArchitecturePriority</key><array><string>arm64</string><string>x86_64</string></array>
</dict>
</plist>
`;

const quoted = (word: string): string => `'${word.replaceAll("'", "'\\''")}'`;

export const macRunLine = (self: readonly string[]): string => `${self.map(quoted).join(" ")} launch `;

export const macScriptLine = (self: readonly string[], settings: readonly string[]): string =>
  [...(settings.length === 0 ? [] : ["env"]), ...settings.map(quoted), macRunLine(self)].join(" ");

// The app ends at once, and Agent Hub goes on in a group of its own (`set -m`): a Mac only shows an app
// that still runs, and would not run it again at the next click.
const script = (line: string): string => `#!/bin/sh
set -m
${line}</dev/null >/dev/null 2>&1 &
`;

export function readMacApp(app: string): string {
  return readFileSync(scriptOf(app), "utf8");
}

// Never a folder that does not hold our script: the mark is a file that anything can change.
export function removeMacApp(app: string): void {
  if (existsSync(scriptOf(app))) rmSync(app, { recursive: true, force: true });
}

const register =
  "/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister";

export async function makeMacApp(
  app: string,
  line: string,
  icon: string | undefined,
  run: RunCommand,
): Promise<void> {
  mkdirSync(join(app, "Contents", "Resources"), { recursive: true });
  mkdirSync(join(app, "Contents", "MacOS"), { recursive: true });
  if (icon !== undefined)
    await Bun.write(join(app, "Contents", "Resources", "agenthub.icns"), await Bun.file(icon).bytes());
  await writeFileAtomic(join(app, "Contents", "Info.plist"), about);
  await writeFileAtomic(scriptOf(app), script(line), 0o755);
  // Spotlight finds a new app at once. Without this it can take a while.
  await run([register, "-f", app], { timeoutMs: 20_000 }).catch(() => undefined);
}
