// The part of `scripts/smoke-install.ts` that opens Agent Hub as a person does: from the Start menu
// on Windows, or from the apps on Linux and on a Mac.
import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import type { DesktopStatus } from "../../src/shared/desktop.ts";
import { macApp, macRunLine, readMacApp } from "../../src/server/platform/menu-entry-mac.ts";
import { readLocalStatus } from "../../src/server/platform/local-server.ts";
import { readStoredPort } from "../../src/server/platform/port.ts";

export class SmokeFailure extends Error {}

type Env = Record<string, string | undefined>;

interface Installed {
  // The installed program.
  readonly installed: string;
  // The data home of the test.
  readonly home: string;
  readonly root: string;
  readonly env: Env;
}

interface EntrySmoke {
  readonly entryFile: () => Promise<string>;
  readonly checkContent: (file: string) => Promise<void>;
  readonly opens: (file: string) => Promise<void>;
  readonly explainsTakenPort: (file: string) => Promise<void>;
  readonly makesItself: (file: string) => Promise<void>;
}

const windows = process.platform === "win32";
const mac = process.platform === "darwin";

async function run(command: string[], env: Env): Promise<string> {
  console.log(`$ ${command.join(" ").slice(0, 300)}`);
  const child = Bun.spawn(command, {
    env,
    stdin: "ignore",
    stdout: "pipe",
    stderr: "inherit",
    timeout: 120_000,
  });
  const out = (await new Response(child.stdout).text()).trim();
  if ((await child.exited) !== 0) throw new SmokeFailure(`${command[0] ?? ""} ended with an error: ${out}`);
  if (out !== "") console.log(out);
  return out;
}

// Starts a program that can stay, such as the page of a problem. A pipe would wait for its end.
async function start(command: string[], env: Env): Promise<void> {
  console.log(`$ ${command.join(" ")}`);
  const child = Bun.spawn(command, { env, stdio: ["ignore", "ignore", "ignore"] });
  await Promise.race([child.exited, Bun.sleep(1_000)]);
}

async function until<T>(what: string, look: () => Promise<T | null> | T | null, seconds = 90): Promise<T> {
  const end = Date.now() + seconds * 1_000;
  while (Date.now() < end) {
    const found = await look();
    if (found !== null) return found;
    await Bun.sleep(200);
  }
  throw new SmokeFailure(`${what} did not happen in ${String(seconds)} seconds`);
}

function check(good: boolean, what: string): void {
  if (!good) throw new SmokeFailure(what);
  console.log(`[ok] ${what}`);
}

export function entrySmoke({ installed, home, root, env }: Installed): EntrySmoke {
  const mark = join(home, "state", "menu-entry.json");
  const tabs = join(root, "tabs");
  const powershell = (script: string, extra: Env = {}): Promise<string> =>
    run(["powershell.exe", "-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", script], {
      ...env,
      ...extra,
    });

  // On Linux, a stand-in for the browser notes each address. On Windows and a Mac, the real browser opens, and
  // the log of the launch tells the address.
  const bin = join(root, "bin");
  const real = windows || mac;
  const openEnv: Env = real
    ? env
    : { ...env, DISPLAY: ":99", PATH: `${bin}:${env["PATH"] ?? ""}`, SMOKE_TABS: tabs };
  if (!real) {
    mkdirSync(bin, { recursive: true });
    writeFileSync(join(bin, "xdg-open"), '#!/bin/sh\necho "$1" >> "$SMOKE_TABS"\n');
    chmodSync(join(bin, "xdg-open"), 0o755);
  }
  const opened = (): string[] => {
    const file = real ? join(home, "logs", "agenthub.log") : tabs;
    if (!existsSync(file)) return [];
    const lines = readFileSync(file, "utf8").split("\n");
    return real
      ? lines.flatMap((line) => /Opened a tab: (\S+)/.exec(line)?.[1] ?? [])
      : lines.filter((line) => line !== "");
  };
  const port = (): number => readStoredPort(join(home, "state", "port.json")) ?? 0;
  const status = (): ReturnType<typeof readLocalStatus> => readLocalStatus(port());
  // A computer that is busy, such as with the first start of its browser, can answer late. No answer yet says
  // nothing about the server; the answer itself must be right at once.
  const answer = async (): Promise<DesktopStatus> => {
    const given = await until("an answer of Agent Hub", status, 30);
    console.log(`Agent Hub says: process ${String(given.pid)}, supervised ${String(given.supervised)}`);
    return given;
  };

  async function entryFile(): Promise<string> {
    if (mac) return macApp(homedir());
    if (!windows) {
      const data = env["XDG_DATA_HOME"] ?? "";
      return join(
        data === "" ? join(homedir(), ".local", "share") : data,
        "applications",
        "agenthub.desktop",
      );
    }
    return join(await powershell("[Environment]::GetFolderPath('Programs')"), "Agent Hub.lnk");
  }

  // A choice in the Start menu goes through the same call of Windows (ShellExecute).
  async function click(file: string): Promise<void> {
    if (windows) await powershell("Start-Process -FilePath $env:ENTRY", { ENTRY: file });
    // By its name, as Spotlight does.
    else if (mac) await run(["open", "-a", "Agent Hub"], openEnv);
    else if (Bun.which("gio") !== null) await start(["gio", "launch", file], openEnv);
    else {
      const line = /^Exec=(.*)$/m.exec(readFileSync(file, "utf8"))?.[1] ?? "";
      await start(["sh", "-c", line], openEnv);
    }
  }

  const newTabs = async (before: number): Promise<string[]> => {
    await until("a new tab", () => (opened().length > before ? true : null));
    // A second tab would come within this time.
    await Bun.sleep(4_000);
    return opened().slice(before);
  };

  // A slow start opens the page of the launch, which goes on to Agent Hub in the same tab.
  const isOurPage = (tab = ""): boolean =>
    tab === `http://127.0.0.1:${String(port())}` || /^http:\/\/127\.0\.0\.1:\d+\/[0-9a-f-]{36}\/$/.test(tab);

  const cli = (...argv: string[]): Promise<string> => run([installed, ...argv], env);

  async function checkContent(file: string): Promise<void> {
    if (mac) {
      check(readMacApp(file).includes(macRunLine([installed])), "the entry runs the installed program");
      const about = join(file, "Contents");
      await run(["plutil", "-lint", join(about, "Info.plist")], env);
      const icon = await run(["sips", "-g", "format", join(about, "Resources", "agenthub.icns")], env);
      check(icon.includes("icns"), "the entry has its icon");
      return;
    }
    if (!windows) {
      const text = readFileSync(file, "utf8");
      check(text.includes(`"${installed}" launch\n`), "the entry runs the installed program");
      const icon = /^Icon=(.*)$/m.exec(text)?.[1] ?? "";
      check(existsSync(icon), "the entry has its icon");
      if (Bun.which("desktop-file-validate") !== null) await run(["desktop-file-validate", file], env);
      return;
    }
    const [target = "", args = "", icon = ""] = (
      await powershell(
        "$l = (New-Object -ComObject WScript.Shell).CreateShortcut($env:ENTRY); $l.TargetPath; $l.Arguments; $l.IconLocation",
        { ENTRY: file },
      )
    ).split(/\r?\n/);
    check(target.toLowerCase().endsWith("\\system32\\conhost.exe"), "the entry starts with no console");
    check(args === `--headless "${installed}" launch`, "the entry runs the installed program");
    check(icon.toLowerCase() === `${installed.toLowerCase()},0`, "the entry has the icon of the program");
    const icons = await run(
      [
        "powershell.exe",
        "-NoProfile",
        "-ExecutionPolicy",
        "Bypass",
        "-File",
        resolve("scripts/lib/watch-windows.ps1"),
      ],
      { ...env, WATCH_ICON: installed },
    );
    check(Number(icons.split(":")[1]) > 0, "the program has an icon");
  }

  // Every window that shows while `work` runs. Windows only.
  async function windowsDuring(work: (seen: () => string[]) => Promise<void>): Promise<string[]> {
    if (!windows) {
      await work(() => []);
      return [];
    }
    const file = join(root, `watch-${crypto.randomUUID()}`);
    const output = `${file}.txt`;
    writeFileSync(file, "");
    const child = Bun.spawn(
      [
        "powershell.exe",
        "-NoProfile",
        "-ExecutionPolicy",
        "Bypass",
        "-File",
        resolve("scripts/lib/watch-windows.ps1"),
      ],
      { env: { ...env, WATCH_FILE: file }, stdin: "ignore", stdout: Bun.file(output), stderr: "inherit" },
    );
    const lines = (): string[] =>
      readFileSync(output, "utf8")
        .split(/\r?\n/)
        .filter((line) => line !== "");
    try {
      await until("the window watch", () => (existsSync(output) && lines().includes("ready") ? true : null));
      await work(lines);
    } finally {
      rmSync(file, { force: true });
      await child.exited;
    }
    const seen = lines().filter((line) => line !== "ready");
    console.log(`Windows that showed: ${JSON.stringify(seen)}`);
    return seen;
  }
  const isBrowser = (line: string): boolean => /\|(msedge|chrome|firefox)$/i.test(line);
  const isConsole = (line: string): boolean => /^(ConsoleWindowClass|CASCADIA|PseudoConsole)/.test(line);

  return {
    entryFile,
    checkContent,

    // Agent Hub runs when this starts and when it ends.
    async opens(file: string): Promise<void> {
      if (windows && process.env["PROBE_AGAIN"] !== "1") {
        const control = await windowsDuring(async () => {
          await powershell("Start-Process conhost.exe -ArgumentList 'cmd.exe /c ping -n 3 127.0.0.1'");
          await Bun.sleep(3_000);
        });
        check(control.some(isConsole), "the watch sees a console window that shows");
      }
      await cli("stop");
      let count = opened().length;
      const seen = await windowsDuring(async (shown) => {
        await click(file);
        const tab = await newTabs(count);
        check(tab.length === 1 && isOurPage(tab[0]), "the entry of a stopped Agent Hub opens one page");
        await until("the start", status);
        if (windows)
          await until("the window of the browser", () => (shown().some(isBrowser) ? true : null), 30);
      });
      check(!seen.some(isConsole), "no console window showed");
      const first = await answer();
      check(first.supervised, "Agent Hub runs under its supervisor");

      count = opened().length;
      await click(file);
      check((await newTabs(count)).length === 1, "with Agent Hub running, the entry opens its page once");
      check((await answer()).pid === first.pid, "the running Agent Hub goes on");

      await cli("stop");
      count = opened().length;
      await Promise.all([click(file), click(file)]);
      check((await newTabs(count)).length === 1, "a double click opens one tab");
    },

    // Another program takes the port while Agent Hub is stopped.
    async explainsTakenPort(file: string): Promise<void> {
      await cli("stop");
      const old = port();
      // Windows can hold a port for a moment after its program ended.
      const blocker = await until("a free port", () => {
        try {
          return Bun.serve({ hostname: "127.0.0.1", port: old, fetch: () => new Response("") });
        } catch {
          return null;
        }
      });
      try {
        const count = opened().length;
        await click(file);
        const [tab = ""] = await newTabs(count);
        const text = async (): Promise<string> =>
          (await fetch(tab, { headers: { "accept-language": "es" } })).text();
        await until("the page about the port", async () =>
          (await text()).includes("Otro programa de este ordenador") ? true : null,
        );
        check(true, "a taken port shows why, in the language of the browser");
        await fetch(`${tab}port`, { method: "POST" });
        await until("the way on to Agent Hub", async () =>
          (await text()).includes("Agent Hub está listo") ? true : null,
        );
        check(port() > old && (await answer()).port > old, "the button moves Agent Hub to another address");
      } finally {
        await blocker.stop(true);
      }
    },

    // A copy from before this entry, after its update: no mark and no entry. Then an entry at an old
    // place, and one that the person deleted.
    async makesItself(file: string): Promise<void> {
      const again = async (): Promise<void> => {
        await cli("stop");
        await cli("start");
      };
      const made = (): Promise<true> => until("the entry", () => (existsSync(file) ? true : null));
      const drop = (): void => {
        rmSync(file, { recursive: true, force: true });
      };
      drop();
      rmSync(mark, { force: true });
      await cli("start");
      await made();
      await until("the mark", () => (existsSync(mark) ? true : null));
      await checkContent(file);
      check(true, "an updated copy makes the entry by itself");

      const content = mac ? join(file, "Contents", "MacOS", "agenthub-launch") : file;
      const good = readFileSync(content).length;
      writeFileSync(content, "an entry at an old place");
      await again();
      await until("the repair", () => (readFileSync(content).length === good ? true : null));
      await checkContent(file);
      check(true, "an entry at an old place is repaired");

      drop();
      await again();
      await Bun.sleep(8_000);
      check(!existsSync(file), "an entry that the person deleted stays away");

      rmSync(mark);
      await again();
      await made();
    },
  };
}
