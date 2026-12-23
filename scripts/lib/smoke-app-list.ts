// The part of `scripts/smoke-install.ts` that looks at the installed apps of Windows.
import { existsSync } from "node:fs";
import { dirname } from "node:path";
import { startTerminal } from "../../src/server/platform/terminal.ts";
import { appListKey } from "../../src/server/platform/windows-app-list.ts";
import { SmokeFailure } from "./smoke-entry.ts";

// Null when the list has no Agent Hub.
async function readEntry(): Promise<ReadonlyMap<string, string> | null> {
  const child = Bun.spawn(["reg", "query", appListKey], { stdout: "pipe", stderr: "ignore" });
  const out = await new Response(child.stdout).text();
  if ((await child.exited) !== 0) return null;
  return new Map(
    [...out.matchAll(/^ {4}(\w+) {4}REG_\w+ {4}(.*?)\r?$/gm)].map(([, name, value]) => [name!, value!]),
  );
}

/** Waits until the list shows the program with this version: a start writes it a moment later. */
export async function checkAppList(installed: string, version: string): Promise<void> {
  let entry = await readEntry();
  for (let attempt = 0; attempt < 60 && entry?.get("DisplayVersion") !== version; attempt += 1) {
    await Bun.sleep(500);
    entry = await readEntry();
  }
  const shown = JSON.stringify(Object.fromEntries(entry ?? []));
  if (
    entry?.get("DisplayVersion") !== version ||
    entry.get("DisplayName") !== "Agent Hub" ||
    entry.get("DisplayIcon")?.toLowerCase() !== installed.toLowerCase()
  )
    throw new SmokeFailure(`the installed apps do not show Agent Hub ${version}: ${shown}`);
  console.log(`[ok] the installed apps show Agent Hub ${version}: ${shown}`);
}

/** The command of the Uninstall button, in its parts. */
export async function uninstallFromAppList(): Promise<string[]> {
  const line = (await readEntry())?.get("UninstallString") ?? "";
  const parts = [...line.matchAll(/"([^"]*)"|(\S+)/g)].map(([, quoted, plain]) => quoted ?? plain ?? "");
  if (parts.length === 0) throw new SmokeFailure("the installed apps have no way to uninstall");
  return parts;
}

/** A person who presses Uninstall and says no: the window waits at the end, and nothing goes. */
export async function sayNoToUninstall(env: Record<string, string | undefined>): Promise<void> {
  const all: Record<string, string | undefined> = {
    ...env,
    AGENTHUB_UNINSTALL_YES: "",
    TERM: "xterm-256color",
  };
  const terminal = startTerminal(await uninstallFromAppList(), {
    cwd: dirname((await readEntry())?.get("DisplayIcon") ?? ""),
    environment: Object.fromEntries(
      Object.entries(all).filter((entry): entry is [string, string] => entry[1] !== undefined),
    ),
    timeoutMs: 60_000,
  });
  const shows = async (words: string): Promise<void> => {
    for (let attempt = 0; attempt < 100; attempt += 1) {
      if (terminal.output().includes(words)) return;
      await Bun.sleep(300);
    }
    throw new SmokeFailure(`the uninstall did not show "${words}": ${terminal.output()}`);
  };
  await shows("Remove Agent Hub from this computer?");
  terminal.write("n\r");
  await shows("Nothing was removed.");
  await shows("Press Enter to close this window.");
  terminal.write("\r");
  const code = await terminal.exited;
  if (code !== 0) throw new SmokeFailure(`the uninstall window ended with ${code}`);
  console.log("[ok] a no in the uninstall window removes nothing, and the window waits");
}

export async function checkAppListGone(installed: string): Promise<void> {
  if ((await readEntry()) !== null)
    throw new SmokeFailure("the uninstall left Agent Hub in the installed apps");
  if (existsSync(dirname(installed))) throw new SmokeFailure(`the uninstall left ${dirname(installed)}`);
  console.log("[ok] the installed apps show no Agent Hub after the uninstall");
}
