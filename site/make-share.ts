// `bun run site:share`: makes the pictures that a chat shows for a link to the site (site/share/).
// Run it again when the first screen changes. It needs Playwright's Chromium.
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "@playwright/test";
import { languages } from "../src/web/app/i18n/define.ts";
import { buildSite } from "./lib/build-site.ts";

// Only the promise and the start of the video, large enough to read in a small preview.
const onlyTheVideo = `
  .header, .hero__actions, .hero__note, .hero__lead, main > :not(.hero) { display: none !important }
  html, body { overflow: hidden }
  .hero { position: relative; max-width: none; height: 630px; padding: 0 }
  .hero__words { position: absolute; left: 56px; top: 50%; width: 440px; transform: translateY(-50%); text-align: left }
  .hero h1 { font-size: 56px }
  .hero__words::before { content: "Agent Hub"; display: block; margin-bottom: 22px; color: var(--muted); font-size: 30px; font-weight: 850 }
  .video { position: absolute; left: 520px; top: 95px; width: 782px; max-width: none; margin: 0 }
`;

const preinstalled = "/opt/pw-browsers/chromium";
const folder = mkdtempSync(join(tmpdir(), "agenthub-share-"));
const browser = await chromium.launch(existsSync(preinstalled) ? { executablePath: preinstalled } : {});
try {
  await buildSite({ out: folder, release: "1.0.0" });
  await Promise.all(
    languages.map(async (language) => {
      const page = await browser.newPage({
        viewport: { width: 1200, height: 630 },
        reducedMotion: "reduce",
        bypassCSP: true,
      });
      await page.goto(pathToFileURL(join(folder, language, "index.html")).href);
      await page.addStyleTag({ content: onlyTheVideo });
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: join(import.meta.dir, "share", `share-${language}.png`) });
    }),
  );
} finally {
  await browser.close();
  rmSync(folder, { recursive: true, force: true });
}
