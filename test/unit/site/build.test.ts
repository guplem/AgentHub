import { afterAll, beforeAll, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { links, siteAddress } from "../../../site/config.ts";
import { buildSite } from "../../../site/lib/build-site.ts";
import { brokenLinks, outsideAddresses } from "../../../site/lib/links.ts";
import { languages } from "../../../src/web/app/i18n/define.ts";

const root = join(import.meta.dir, "../../..");
const folder = mkdtempSync(join(tmpdir(), "agenthub-site-"));
const soon = join(folder, "soon");
const ready = join(folder, "ready");
const page = (site: string, path: string): string => readFileSync(join(site, path), "utf8");

beforeAll(async () => {
  await Promise.all([buildSite({ out: soon, release: null }), buildSite({ out: ready, release: "0.3.1" })]);
});
afterAll(() => rmSync(folder, { recursive: true, force: true }));

test("every link inside the site leads to a page, a file or a part that exists", () => {
  expect(brokenLinks(soon)).toEqual([]);
  expect(brokenLinks(ready)).toEqual([]);
});

test("every link to a file of the repository names a file that exists", () => {
  const start = `${links.repository}/blob/main/`;
  const files = [...new Set([...outsideAddresses(soon), ...outsideAddresses(ready)])]
    .filter((address) => address.startsWith(start))
    .map((address) => address.slice(start.length));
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

  test(`"${language}" shows the install lines only when a release exists`, () => {
    const line = "releases/latest/download/install.ps1 | iex";
    expect(page(ready, `${language}/index.html`)).toContain(line);
    expect(page(soon, `${language}/index.html`)).not.toContain("releases/latest/download");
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

  test(`"${language}" is small enough for a slow phone`, () => {
    expect(page(ready, `${language}/index.html`).length).toBeLessThan(220_000);
  });
}

test("the root leads to a language, also with no script", () => {
  const html = page(soon, "index.html");
  expect(html).toContain('<noscript><meta http-equiv="refresh" content="0;url=en/"/></noscript>');
  for (const language of languages) expect(html).toContain(`href="${language}/"`);
});
