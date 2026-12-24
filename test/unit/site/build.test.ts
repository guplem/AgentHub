import { afterAll, beforeAll, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { links, siteAddress } from "../../../site/config.ts";
import { buildSite } from "../../../site/lib/build-site.ts";
import { brokenLinks, outsideAddresses } from "../../../site/lib/links.ts";
import { languages } from "../../../src/web/app/i18n/define.ts";

const root = join(import.meta.dir, "../../..");
const folder = mkdtempSync(join(tmpdir(), "agenthub-site-"));
const ready = join(folder, "ready");
const page = (site: string, path: string): string => readFileSync(join(site, path), "utf8");

beforeAll(async () => {
  await buildSite({ out: ready, release: "0.3.1" });
});
afterAll(() => rmSync(folder, { recursive: true, force: true }));

test("every link inside the site leads to a page, a file or a part that exists", () => {
  expect(brokenLinks(ready)).toEqual([]);
});

test("every link to a file of the repository names a file that exists", () => {
  const start = `${links.repository}/blob/main/`;
  const files = [...new Set(outsideAddresses(ready))]
    .filter((address) => address.startsWith(start))
    .map((address) => address.slice(start.length).split("#")[0]!);
  expect(files.length).toBeGreaterThan(0);
  for (const file of files)
    expect({ file, exists: existsSync(join(root, file)) }).toEqual({ file, exists: true });
});

for (const language of languages) {
  test(`"${language}" names its language, its address and the other languages`, () => {
    const html = page(ready, `${language}/index.html`);
    expect(html).toContain(`<html lang="${language}"`);
    expect(html).toContain(`<link rel="canonical" href="${siteAddress}${language}/"/>`);
    for (const other of [...languages, "x-default"]) expect(html).toContain(`hrefLang="${other}"`);
    expect(html).toContain(`property="og:image" content="${siteAddress}share-${language}.png"`);
    expect(existsSync(join(ready, `share-${language}.png`))).toBe(true);
  });

  test(`"${language}" shows the install lines and the version`, () => {
    const line = "releases/latest/download/install.ps1 | iex";
    expect(page(ready, `${language}/index.html`)).toContain(line);
    expect(page(ready, `${language}/index.html`)).toContain("0.3.1");
  });

  test(`"${language}" offers a Mac its line and its part of the guide, and says that it is in testing`, () => {
    const html = page(ready, `${language}/index.html`);
    const mac = html.indexOf('id="mac"');
    const sheet = html.slice(mac, html.indexOf("install__version", mac));
    expect(sheet).toContain("releases/latest/download/install.sh | sh");
    expect(sheet).toContain("releases/latest/download/uninstall.sh | sh");
    const testing = { en: "Mac, in testing", es: "Mac, en pruebas", ca: "Mac, en proves" }[language];
    // Not from the start: the description in the head has these words too.
    const hero = html.slice(html.indexOf('class="hero"'), html.indexOf('id="install"'));
    expect(hero).toContain(testing);
    expect(sheet).toContain(testing);
    // GitHub makes the name of a part from its title.
    const part = testing.toLowerCase().replace(",", "").replaceAll(" ", "-");
    expect(sheet).toContain(`docs/install/${language}.md#${part}"`);
    const guide = readFileSync(join(root, "docs/install", `${language}.md`), "utf8");
    expect(guide).toContain(`\n## ${testing}\n`);
    expect(guide).toContain(`(#${part})`);
  });

  test(`"${language}" may load nothing from another site`, () => {
    const html = page(ready, `${language}/index.html`);
    expect(html).toContain("default-src &#x27;none&#x27;");
    const loaded = [
      ...html.matchAll(/<(?:script|img|link rel="(?:preload|icon|stylesheet)")[^>]*(?:src|href)="([^"]+)"/g),
    ];
    expect(loaded.length).toBeGreaterThan(0);
    for (const [, address] of loaded) expect(address).toStartWith("../");
  });

  test(`"${language}" shows its own video, which loads only when the visitor plays it`, () => {
    const html = page(ready, `${language}/index.html`);
    const [tag = ""] = /<video[^>]*>/.exec(html) ?? [];
    expect(tag).toContain(`src="../assets/video-${language}-`);
    expect(tag).toContain(`poster="../assets/video-${language}-`);
    expect(tag).toContain('preload="none"');
    // With no script, the controls of the browser play it.
    expect(tag).toContain("controls");
    expect(html).toContain("media-src &#x27;self&#x27;");
    expect(html.indexOf("<video")).toBeLessThan(html.indexOf('id="examples"'));
    const film = join(ready, language, /src="([^"]+)"/.exec(tag)?.[1] ?? "");
    expect(statSync(film).size).toBeLessThan(6_000_000);
  });

  test(`"${language}" is small enough for a slow phone`, () => {
    expect(page(ready, `${language}/index.html`).length).toBeLessThan(220_000);
  });
}

test("the root leads to a language, also with no script", () => {
  const html = page(ready, "index.html");
  expect(html).toContain('<noscript><meta http-equiv="refresh" content="0;url=en/"/></noscript>');
  for (const language of languages) expect(html).toContain(`href="${language}/"`);
});
