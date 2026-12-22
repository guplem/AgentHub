// `bun run readme-image`: makes the pictures of README.md from real captures of the demo, and writes
// them to docs/images/. Run it again when a screen that they show changes.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { chromium, type Page } from "@playwright/test";
import { heroPage, phonePage, readmeShots } from "./lib/readme-pages.ts";

const root = resolve(import.meta.dir, "..");
const out = join(root, "docs", "images");
const shots = mkdtempSync(join(tmpdir(), "agenthub-readme-"));

// The page that draws the picture turns it into WebP: a third of the size of a PNG.
async function savePicture(page: Page, file: string): Promise<void> {
  const png = await page.locator("#picture").screenshot({ omitBackground: true });
  const base64 = await page.evaluate(async (source) => {
    const image = new Image();
    image.src = `data:image/png;base64,${source}`;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    canvas.getContext("2d")?.drawImage(image, 0, 0);
    return canvas.toDataURL("image/webp", 0.88).split(",")[1] ?? "";
  }, png.toString("base64"));
  const bytes = Buffer.from(base64, "base64");
  writeFileSync(join(out, file), bytes);
  console.log(`docs/images/${file}: ${String(Math.round(bytes.length / 1024))} KB`);
}

try {
  const only = [...new Set(Object.values(readmeShots).map((shot) => shot.screen))];
  const capture = Bun.spawnSync(
    [
      process.execPath,
      "scripts/capture.ts",
      "--out",
      shots,
      "--theme",
      "light",
      ...only.flatMap((name) => ["--only", name]),
    ],
    { cwd: root, stdio: ["ignore", "ignore", "inherit"] },
  );
  if (capture.exitCode !== 0) process.exit(1);
  const source = (name: keyof typeof readmeShots): string => {
    const { screen, viewport } = readmeShots[name];
    const png = readFileSync(join(shots, `${screen}-${viewport}-light.png`));
    return `data:image/png;base64,${png.toString("base64")}`;
  };
  mkdirSync(out, { recursive: true });
  const preinstalled = "/opt/pw-browsers/chromium";
  const browser = await chromium.launch(existsSync(preinstalled) ? { executablePath: preinstalled } : {});
  try {
    const page = await browser.newPage({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 2 });
    await page.setContent(heroPage(source("chat"), source("agents"), source("panel")));
    await savePicture(page, "hero.webp");
    for (const name of ["setup", "question", "classPanel"] as const) {
      await page.setContent(phonePage(source(name)));
      await savePicture(page, `${readmeShots[name].file}.webp`);
    }
  } finally {
    await browser.close();
  }
} finally {
  rmSync(shots, { recursive: true, force: true });
}
