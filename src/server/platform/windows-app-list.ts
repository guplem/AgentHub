// Puts Agent Hub among the installed apps of Windows, where a person looks to uninstall a program.
// Agent Hub does it at each start, because an installed copy updates itself and never runs the
// install script again. The list is that of this user, so it needs no administrator. Only
// `install/uninstall.ps1` takes the entry away, and it does so last.
import { dirname, join } from "node:path";
import uninstallScript from "../../../install/uninstall.ps1" with { type: "text" };
import { writeFileAtomic } from "../state/files.ts";
import { windowsSystemRoot } from "./background.ts";
import { runCommand } from "./command.ts";
import { isInstalledCopy, type MenuEntryOptions } from "./menu-entry.ts";
import { nameKey } from "./same-name.ts";

export const appListKey = "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\AgentHub";
const stepTimeoutMs = 30_000;

// The place that the uninstall script empties. A copy elsewhere, such as in Downloads, is not its work.
function isUsualPlace(program: string, env: MenuEntryOptions["env"]): boolean {
  const local = env["LOCALAPPDATA"] ?? "";
  const usual = join(local, "Programs", "AgentHub", "agenthub.exe");
  return local !== "" && nameKey(program, "win32") === nameKey(usual, "win32");
}

/** Shows this program in the list, with its present version. Throws when Windows refuses it. */
export async function showInAppList(options: MenuEntryOptions): Promise<void> {
  const { system, env, build, run = runCommand } = options;
  const [program = ""] = system.self;
  if (system.platform !== "win32" || !isInstalledCopy(options) || !isUsualPlace(program, env)) return;

  const folder = dirname(program);
  const script = join(folder, "uninstall.ps1");
  await writeFileAtomic(script, uninstallScript);
  const powershell = `${windowsSystemRoot(env)}\\System32\\WindowsPowerShell\\v1.0\\powershell.exe`;
  const values: readonly (readonly [name: string, value: string | number])[] = [
    ["UninstallString", `"${powershell}" -NoProfile -ExecutionPolicy Bypass -File "${script}"`],
    ["DisplayIcon", program],
    ["DisplayVersion", build.version],
    ["Publisher", "Agent Hub"],
    ["InstallLocation", folder],
    ["URLInfoAbout", "https://github.com/guplem/AgentHub"],
    ["EstimatedSize", Math.ceil(Bun.file(program).size / 1024)],
    ["NoModify", 1],
    ["NoRepair", 1],
    // Windows shows an entry that has a name, so the name comes when the rest is there.
    ["DisplayName", "Agent Hub"],
  ];
  for (const [name, value] of values) {
    const type = typeof value === "number" ? "REG_DWORD" : "REG_SZ";
    const command = ["reg", "add", appListKey, "/v", name, "/t", type, "/d", String(value), "/f"];
    const { exitCode, stderr } = await run(command, { timeoutMs: stepTimeoutMs, env });
    if (exitCode !== 0) throw new Error(`Windows did not take ${name}: ${stderr.trim()}`);
  }
}
