import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { texts as siteTexts } from "../../../site/texts/index.ts";
import { languages, powershellTexts, scriptPath, shellTexts, type Texts } from "./scripts.ts";

const scripts: Readonly<Record<string, Texts>> = {
  "install.ps1": powershellTexts("install.ps1"),
  "install.sh": shellTexts("install.sh"),
  "uninstall.ps1": powershellTexts("uninstall.ps1"),
  "uninstall.sh": shellTexts("uninstall.sh"),
};

const blanks = (text: string): string[] => (text.match(/\{\d\}/g) ?? []).sort();

for (const [name, texts] of Object.entries(scripts)) {
  test(`${name} says the same things in the three languages`, () => {
    expect(Object.keys(texts.en).length).toBeGreaterThan(10);
    for (const language of languages) {
      expect(Object.keys(texts[language])).toEqual(Object.keys(texts.en));
      for (const [key, text] of Object.entries(texts[language]))
        expect([language, key, blanks(text)]).toEqual([language, key, blanks(texts.en[key]!)]);
    }
  });
}

// The `sh` of a Mac takes the first byte of such a character as a part of the name.
test("in the shell scripts, no variable runs into a character that is not ASCII", () => {
  for (const name of ["install.sh", "uninstall.sh"])
    expect(readFileSync(scriptPath(name), "utf8").match(/\$\w+[^ -~\s]/g) ?? []).toEqual([]);
});

test("each problem of the install says the next thing to do", () => {
  for (const name of ["install.ps1", "install.sh"])
    for (const problem of ["offline", "cutOff", "away", "damaged", "diskFull", "notStarted", "other"])
      expect(scripts[name]!.en).toContainKeys([problem, `${problem}Do`]);
  expect(scripts["install.ps1"]!.en).toContainKeys(["stillOpen", "portTaken", "held", "blocked"]);
});

test("the normal course of the install names no path, port or technical thing", () => {
  const normal = /^(hello|helloAgain|calm|\w+ing|\w+ed|ready|opens|address|next)$/;
  for (const name of ["install.ps1", "install.sh"])
    for (const language of languages)
      for (const [key, text] of Object.entries(scripts[name]![language]))
        if (normal.test(key) && !["damaged", "notStarted"].includes(key))
          expect(text).not.toMatch(/PATH|SHA|checksum|port\b|puerto|\\Users|\.local|release|PowerShell/);
});

const root = join(import.meta.dir, "../../..");

test("the pictures of the guide show the words of the script", () => {
  const texts = scripts["install.ps1"]!.en;
  const lines = Object.values(texts).flatMap((text) => text.split("\n"));
  for (const name of ["powershell-working", "powershell-done"]) {
    const svg = readFileSync(join(root, "docs/install/pictures", `${name}.svg`), "utf8");
    const words = [...svg.matchAll(/<text[^>]*>([^<]*)</g)].map(([, text]) => text!);
    const own = words.filter(
      (text) => !/^(Windows PowerShell|Agent Hub|http:.*|\d+%|\d+ of \d+ MB)$/.test(text),
    );
    expect(own.length).toBeGreaterThan(3);
    for (const text of own) expect(lines).toContain(text);
  }
});

const shell = scripts["install.sh"]!;

test("the pictures of a Mac show the words of the script", () => {
  const whole = Object.values(shell.en).map((text) => text.replaceAll("\n", " "));
  for (const name of ["terminal-working", "terminal-done"]) {
    const svg = readFileSync(join(root, "docs/install/pictures", `${name}.svg`), "utf8");
    const own = [...svg.matchAll(/<text[^>]*>([^<]*)</g)]
      .map(([, text]) => text!)
      .filter((text) => !/^(Terminal|Agent Hub|http:.*|\d+%|\d+ of \d+ MB)$/.test(text));
    expect(own.length).toBeGreaterThan(3);
    // The Terminal cuts a long line at a space.
    for (const text of own) expect(whole.filter((each) => each.includes(text))).not.toEqual([]);
  }
});

test("the guide names each problem of a Mac, in the words of the script", () => {
  for (const language of languages) {
    const guide = readFileSync(join(root, "docs/install", `${language}.md`), "utf8");
    const mac = guide.slice(guide.indexOf("\n## Mac"), guide.indexOf("\n## Linux"));
    const texts = shell[language];
    // A Mac always has the tools of the install, and has its own words for a full disk.
    for (const key of Object.keys(texts).filter((name) => name.endsWith("Do") && name !== "noToolDo")) {
      const problem = key.slice(0, -2);
      const next = problem === "diskFull" ? "diskFullMac" : key;
      expect(mac).toContain(`| ${texts[problem]!} | ${texts[next]!} |`);
    }
    expect(mac).toContain(`| ${texts["oldMac"]!} |`);
    expect(mac).not.toContain("Ctrl");
  }
});

test("the website shows the lines of the script in each language", () => {
  for (const language of languages) {
    const script = scripts["install.ps1"]![language];
    const site = siteTexts[language];
    expect([site.picHello, `${site.picCalm}\n${site.picNoPassword}`, site.picDownloading]).toEqual([
      script["hello"]!,
      script["calm"]!,
      script["downloading"]!,
    ]);
  }
});

test("the guide names each problem and what to do, in the words of the script", () => {
  for (const language of languages) {
    const guide = readFileSync(join(root, "docs/install", `${language}.md`), "utf8");
    const texts = scripts["install.ps1"]![language];
    for (const key of Object.keys(texts).filter((name) => name.endsWith("Do")))
      expect(guide).toContain(`| ${texts[key.slice(0, -2)]!} | ${texts[key]!} |`);
    expect(guide).toContain(texts["noBuild"]!);
  }
});

test("the uninstall of Windows also reads well from its settings, where there is no line to run", () => {
  for (const language of languages)
    for (const text of Object.values(scripts["uninstall.ps1"]![language]))
      expect(text).not.toMatch(/same line|misma línea|mateixa línia/);
});

test("the guide of Windows leads to the installed apps before it shows a line", () => {
  const names = { en: "Installed apps", es: "Aplicaciones instaladas", ca: "Aplicacions instal·lades" };
  for (const language of languages) {
    const guide = readFileSync(join(root, "docs/install", `${language}.md`), "utf8");
    expect(guide.indexOf(`**${names[language]}**`)).toBeGreaterThan(0);
    expect(guide.indexOf(`**${names[language]}**`)).toBeLessThan(guide.indexOf("uninstall.ps1"));
  }
});
