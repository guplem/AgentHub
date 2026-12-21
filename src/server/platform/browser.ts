// Opens a page in the default browser of this computer.
import type { Spawner } from "./background.ts";

// The command, or null on a Linux computer with no desktop.
export function browserCommand(
  platform: NodeJS.Platform,
  env: Readonly<Record<string, string | undefined>>,
  url: string,
): string[] | null {
  // Not `cmd /c start`: cmd reads characters such as & in the address as its own syntax.
  if (platform === "win32") return ["rundll32.exe", "url.dll,FileProtocolHandler", url];
  if (platform === "darwin") return ["open", url];
  if (env["DISPLAY"] === undefined && env["WAYLAND_DISPLAY"] === undefined) return null;
  // xdg-open can run the browser itself: in the background, it never holds Agent Hub.
  return [
    "sh",
    "-c",
    'command -v xdg-open >/dev/null || exit 127; xdg-open "$1" </dev/null >/dev/null 2>&1 &',
    "sh",
    url,
  ];
}

export async function openInBrowser(
  platform: NodeJS.Platform,
  env: Readonly<Record<string, string | undefined>>,
  url: string,
  spawn: Spawner,
): Promise<boolean> {
  const command = browserCommand(platform, env, url);
  if (command === null) return false;
  try {
    return (await spawn(command, { detached: false, env })) === 0;
  } catch {
    return false;
  }
}
