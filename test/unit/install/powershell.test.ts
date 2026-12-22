import { afterAll, describe, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  personEnvironment,
  powershellTexts,
  runPlain,
  scriptPath,
  serveRelease,
  type Mode,
} from "./scripts.ts";

// Windows PowerShell on Windows, as a person has it. PowerShell 7 elsewhere, when there is one.
const shell =
  process.platform === "win32" ? "powershell.exe" : (process.env["AGENTHUB_TEST_PWSH"] ?? Bun.which("pwsh"));
const texts = powershellTexts("install.ps1");
const whole = readFileSync(scriptPath("install.ps1"), "utf8");
const lastLine = "\n  Start-Install\n}";
const release = await serveRelease();
afterAll(release.stop);

const run = async (script: string, from: string): Promise<{ out: string; home: string }> => {
  const file = join(mkdtempSync(join(tmpdir(), "agenthub-install-test-")), "script.ps1");
  writeFileSync(file, script);
  const env = personEnvironment(from, "es");
  const text = `[Console]::OutputEncoding = [Text.Encoding]::UTF8; iex ([IO.File]::ReadAllText('${file}'))`;
  const result = await runPlain([shell!, "-NoProfile", "-Command", text], env);
  return { out: result.out.replaceAll("\r\n", "\n"), home: env["LOCALAPPDATA"]! };
};

describe.skipIf(shell === null)("install.ps1", () => {
  test("the bar, the lines and the end of a session", async () => {
    // The functions of the script, with this in the place of the install.
    const probe = `
  foreach ($done in 0, 41, 100, 130) { $bar = Measure-Bar $done 100 28; "bar $done $($bar.Full) $($bar.Percent)" }
  "lines " + ((Split-Text "one two three\`nfour five" 9) -join '|')
  "disk $(Get-FileProblem (New-Object AggregateException 'x', (New-Object IO.IOException 'x', 0x80070070)))"
  "virus $(Get-FileProblem (New-Object ComponentModel.Win32Exception 225))"
  "other [$(Get-FileProblem (New-Object IO.IOException 'x'))]"
  "long " + ((Split-Text 'see http://127.0.0.1:7460/abcdef now' 10) -join '|')
}
"left " + @(Get-Command Start-Install, Get-Text -ErrorAction SilentlyContinue).Count + " $ErrorActionPreference"`;
    expect(whole).toContain(lastLine);
    const { out } = await run(
      whole.replace(lastLine, () => probe),
      "http://127.0.0.1:1",
    );
    expect(out.trim().split("\n")).toEqual([
      "bar 0 0 0",
      "bar 41 11 41",
      "bar 100 28 100",
      "bar 130 28 100",
      "lines one two|three|four five",
      "disk diskFull",
      "virus held",
      "other []",
      "long see|http://127.0.0.1:7460/abcdef|now",
      "left 0 Continue",
    ]);
  }, 60_000);

  const failures: readonly [string, Mode | null, string][] = [
    ["a download that breaks off", "cut", "cutOff"],
    ["a download with another checksum", "damaged", "damaged"],
    ["a release that is not there", "gone", "away"],
    ["no internet", null, "offline"],
  ];
  for (const [name, mode, problem] of failures)
    test(`${name} ends with calm words and installs nothing`, async () => {
      const { out, home } = await run(
        whole,
        mode === null ? "http://127.0.0.1:1" : `${release.address}/${mode}`,
      );
      expect(out).toContain(texts.es["problem"]!);
      expect(out).toContain(texts.es[problem]!);
      expect(out).toContain(texts.es[`${problem}Do`]!);
      expect(out).not.toContain("\u001b");
      expect(existsSync(join(home, "Programs", "AgentHub", "agenthub.exe"))).toBe(false);
    }, 60_000);
});
