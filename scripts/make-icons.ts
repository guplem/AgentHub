import { existsSync } from "node:fs";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium, type Browser } from "@playwright/test";
import { buildIcns } from "./lib/icns.ts";
import { buildIco } from "./lib/ico.ts";

const root = join(import.meta.dir, "..");
const sourceDir = join(root, "assets", "icon");
const outDir = join(root, "src", "web", "assets", "icons");
const fallbackBrowser = "/opt/pw-browsers/chromium";
const icoSizes = [16, 24, 32, 48, 64, 256];
const icnsSizes = [32, 64, 128, 256, 512, 1024];
// The icons of a Mac leave a margin: the square takes 824 of 1024 pixels.
const macScale = 824 / 1024;

async function launch(): Promise<Browser> {
  try {
    return await chromium.launch();
  } catch (error) {
    if (!existsSync(fallbackBrowser)) throw error;
    return chromium.launch({ executablePath: fallbackBrowser });
  }
}

async function render(
  browser: Browser,
  svg: string,
  size: number,
  transparent: boolean,
): Promise<Uint8Array> {
  const page = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 });
  const html = `<!doctype html><style>html,body{margin:0;background:transparent}svg{display:block;width:${String(size)}px;height:${String(size)}px}</style>${svg}`;
  await page.setContent(html);
  const png = await page.screenshot({ omitBackground: transparent, type: "png" });
  await page.close();
  return png;
}

async function main(): Promise<void> {
  const icon = await readFile(join(sourceDir, "icon.svg"), "utf8");
  const maskable = await readFile(join(sourceDir, "icon-maskable.svg"), "utf8");
  await mkdir(outDir, { recursive: true });
  await copyFile(join(sourceDir, "icon.svg"), join(outDir, "favicon.svg"));

  const browser = await launch();
  try {
    const files: [string, string, number, boolean][] = [
      ["favicon-32.png", icon, 32, true],
      ["apple-touch-icon.png", maskable, 180, false],
      ["icon-192.png", icon, 192, true],
      ["icon-512.png", icon, 512, true],
      ["icon-maskable-512.png", maskable, 512, false],
    ];
    for (const [name, svg, size, transparent] of files) {
      await writeFile(join(outDir, name), await render(browser, svg, size, transparent));
    }
    const images = [];
    for (const size of icoSizes) images.push({ size, png: await render(browser, icon, size, true) });
    await writeFile(join(sourceDir, "agenthub.ico"), buildIco(images));
    const viewBox = `viewBox="${[(1 - 1 / macScale) * 256, (1 - 1 / macScale) * 256, 512 / macScale, 512 / macScale].join(" ")}"`;
    const macIcon = icon.replace('viewBox="0 0 512 512"', viewBox);
    const macImages = [];
    for (const size of icnsSizes) macImages.push({ size, png: await render(browser, macIcon, size, true) });
    await writeFile(join(sourceDir, "agenthub.icns"), buildIcns(macImages));
  } finally {
    await browser.close();
  }
  console.log("Icons written to src/web/assets/icons and assets/icon (agenthub.ico, agenthub.icns)");
}

await main();
