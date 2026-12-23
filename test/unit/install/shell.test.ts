import { afterAll, describe, expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startTerminal } from "../../../src/server/platform/terminal.ts";
import {
  addOlderProgram,
  asMac,
  personEnvironment,
  runPlain,
  scriptPath,
  serveRelease,
  shellTexts,
  type Language,
  type Mode,
  type Run,
} from "./scripts.ts";

const release = await serveRelease();
afterAll(release.stop);
const texts = shellTexts("install.sh");
const command = ["sh", "-c", `sh < "${scriptPath("install.sh")}"`];
const program = (home: string): string => join(home, ".local/bin/agenthub");
const escape = "\u001b";

const install = (mode: Mode, language: Language = "en"): Promise<Run> =>
  runPlain(command, personEnvironment(`${release.address}/${mode}`, language));

describe.skipIf(process.platform === "win32")("install.sh", () => {
  test("a Mac gets the program of its chip, in the language of its settings", async () => {
    const env = personEnvironment(`${release.address}/ok`, "en");
    env["AGENTHUB_LANG"] = "";
    asMac(env, "26.1", "ca-ES");
    const { code, out } = await runPlain(command, env);
    expect(code).toBe(0);
    expect(out).toContain(texts.ca["ready"]!);
    expect(out).not.toContain(texts.ca["opens"]!.split("\n")[0]!);
    for (const key of ["macOpen", "macBackground", "macFolders"])
      expect(out).toContain(texts.ca[key]!.split("\n")[0]!);
    expect(release.asked()).toContain("agenthub-macos-arm64");
  });

  test("a Mac always has a browser to open", async () => {
    const env = personEnvironment(`${release.address}/ok`, "en");
    env["AGENTHUB_INSTALL_NO_OPEN"] = "";
    asMac(env, "26.1");
    const { out } = await runPlain(command, env);
    expect(out).toContain(texts.en["opens"]!.split("\n")[0]!);
  });

  test("a Mac that is too old hears it before the download", async () => {
    const env = personEnvironment(`${release.address}/ok`, "es");
    asMac(env, "12.7.6");
    const { code, out, home } = await runPlain(command, env);
    expect(code).toBe(1);
    expect(out).toContain(texts.es["oldMac"]!);
    expect(existsSync(program(home))).toBe(false);
  });

  // The release goes out also when the build for the Mac failed.
  test("a Mac hears calm words when the newest version has no file for it", async () => {
    const env = personEnvironment(`${release.address}/no-mac`, "ca");
    asMac(env, "26.1");
    const { code, out, home } = await runPlain(command, env);
    expect(code).toBe(1);
    expect(out).toContain(texts.ca["noMacFile"]!);
    expect(out).toContain(texts.ca["noMacFileDo"]!);
    expect(existsSync(program(home))).toBe(false);
  });

  test("a page that a Wi-Fi puts in the way is not taken for a release with no Mac file", async () => {
    const env = personEnvironment(`${release.address}/sign-in-page`, "en");
    asMac(env, "26.1");
    const { out } = await runPlain(command, env);
    expect(out).toContain(texts.en["away"]!);
  });

  test("a pipe gets plain lines with no codes", async () => {
    const { code, out, home } = await install("ok");
    expect(out).toContain(`[ok] ${texts.en["checked"]!}`);
    expect(out).toContain("http://127.0.0.1:7461");
    expect(out).not.toContain(escape);
    expect(out).not.toContain("\r");
    expect(code).toBe(0);
    expect(existsSync(program(home))).toBe(true);
  });

  const failures: readonly [Mode, string][] = [
    ["cut", "cutOff"],
    ["damaged", "damaged"],
    ["gone", "away"],
  ];
  for (const [mode, problem] of failures)
    test(`a download that is ${mode} ends with calm words and installs nothing`, async () => {
      const { code, out, home } = await install(mode, "es");
      expect(out).toContain(texts.es[problem]!);
      expect(out).toContain(texts.es[`${problem}Do`]!);
      expect(code).toBe(1);
      expect(existsSync(program(home))).toBe(false);
    });

  test("no internet is said as such", async () => {
    const { out } = await runPlain(command, personEnvironment("http://127.0.0.1:1", "ca"));
    expect(out).toContain(texts.ca["offline"]!);
  });

  test("a failed update keeps the program that was there", async () => {
    const env = personEnvironment(`${release.address}/damaged`, "en");
    addOlderProgram(env["HOME"]!);
    const { out } = await runPlain(command, env);
    expect(out).toContain(texts.en["helloAgain"]!.split("\n")[0]!);
    expect(readFileSync(program(env["HOME"]!), "utf8")).toBe("old");
    expect(readdirSync(join(env["HOME"]!, ".local/bin"))).toEqual(["agenthub"]);
  });

  test("the end tells the truth about how the program started", async () => {
    const line = (key: string): string => texts.en[key]!.split("\n")[0]!;
    const cases: readonly [Mode, string, number][] = [
      ["not-saved", "nextByHand", 0],
      ["second-try", "next", 0],
      ["second-not-saved", "nextByHand", 0],
      ["not-stopped", "stillOpen", 1],
      ["port-taken", "portTaken", 1],
    ];
    for (const [mode, key, expected] of cases) {
      const { code, out } = await install(mode);
      expect([mode, code]).toEqual([mode, expected]);
      expect(out).toContain(line(key));
      expect(out.includes(texts.en["ready"]!)).toBe(expected === 0);
    }
  }, 20_000);

  test("a terminal gets colours and a true bar, and its cursor back", async () => {
    const env = personEnvironment(`${release.address}/ok`, "en");
    const terminal = startTerminal(command, { cwd: tmpdir(), environment: env, timeoutMs: 20_000 });
    expect(await terminal.exited).toBe(0);
    const out = terminal.output();
    expect(out).toContain("✓");
    expect(out).toContain(texts.en["ready"]!);
    expect(out.lastIndexOf(`${escape}[?25h`)).toBeGreaterThan(out.lastIndexOf(`${escape}[?25l`));
  });

  test("NO_COLOR gives a terminal plain lines", async () => {
    const env = { ...personEnvironment(`${release.address}/ok`, "en"), NO_COLOR: "1" };
    const terminal = startTerminal(command, { cwd: tmpdir(), environment: env, timeoutMs: 20_000 });
    await terminal.exited;
    expect(terminal.output()).toContain("[ok]");
    expect(terminal.output()).not.toContain(escape);
  });

  test("Ctrl+C in the middle of the bar cleans the line and gives the cursor back", async () => {
    const env = personEnvironment(`${release.address}/slow`, "en");
    const terminal = startTerminal(command, { cwd: tmpdir(), environment: env, timeoutMs: 20_000 });
    await new Promise<void>((done) => {
      terminal.onOutput(() => {
        // Half of the file arrived, but for what curl still holds, and no more comes.
        if (/(?:49|50)%/.test(terminal.output())) done();
      });
    });
    terminal.write("\u0003");
    await terminal.exited;
    const end = terminal.output().slice(terminal.output().lastIndexOf("%"));
    expect(end).toContain(`\r${escape}[K${escape}[?25h`);
    expect(end).toContain(texts.en["cancelled"]!);
    expect(existsSync(program(env["HOME"]!))).toBe(false);
  });
});
