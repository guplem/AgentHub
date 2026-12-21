// `bun run capture [--out folder] [--only name]... [--lang en|es|ca]`: starts the demo and writes
// a picture of each named screen (test/e2e/screens/*.ts) at phone and desktop width, light and
// dark. make-change step 9 uses it for the "Before and after" table.
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { chromium } from "@playwright/test";
import type { Screen } from "../test/e2e/screen.ts";
import { locales, plan, viewports } from "./lib/capture-plan.ts";

const { values } = parseArgs({
  options: {
    out: { type: "string", default: "captures" },
    only: { type: "string", multiple: true, default: [] },
    lang: { type: "string", default: "en" },
  },
});
const locale = locales[values.lang as keyof typeof locales] as string | undefined;
if (locale === undefined) {
  console.error(`--lang must be one of: ${Object.keys(locales).join(", ")}`);
  process.exit(2);
}

const root = resolve(import.meta.dir, "..");
const screens: Screen[] = [];
for (const file of [...new Bun.Glob("test/e2e/screens/*.ts").scanSync({ cwd: root })].sort()) {
  const module = (await import(join(root, file))) as { screens?: readonly Screen[] };
  screens.push(...(module.screens ?? []));
}
const byName = new Map(screens.map((screen) => [screen.name, screen]));
const shots = plan([...byName.keys()], values.only);
if (shots.length === 0) {
  console.error(`No screen matches. Known screens: ${[...byName.keys()].join(", ")}`);
  process.exit(2);
}

const free = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: () => new Response("") });
const port = String(free.port);
await free.stop(true);
const demo = Bun.spawn([process.execPath, join(root, "test/e2e/serve-demo.ts")], {
  env: { ...process.env, AGENTHUB_DEMO_PORT: port, AGENTHUB_DEMO_DELAY_MS: "0" },
  stdout: "ignore",
  stderr: "inherit",
});
const base = `http://127.0.0.1:${port}`;
try {
  for (let attempt = 0; ; attempt += 1) {
    if (
      await fetch(`${base}/api/system/ping`).then(
        (r) => r.ok,
        () => false,
      )
    )
      break;
    if (attempt > 100) throw new Error("The demo did not start.");
    await Bun.sleep(100);
  }
  const out = resolve(values.out);
  mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  for (const shot of shots) {
    const screen = byName.get(shot.screen);
    if (screen === undefined) continue;
    const page = await browser.newPage({
      viewport: viewports[shot.viewport],
      deviceScaleFactor: 2,
      colorScheme: shot.scheme,
      reducedMotion: "reduce",
      locale,
    });
    await page.goto(`${base}${screen.path}`);
    await page.evaluate(() => document.fonts.ready);
    await screen.prepare?.(page);
    await page.screenshot({ path: join(out, shot.file), fullPage: screen.fullPage === true });
    await page.close();
    console.log(join(values.out, shot.file));
  }
  await browser.close();
} finally {
  demo.kill();
}
