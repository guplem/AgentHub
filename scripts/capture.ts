// `bun run capture [--out folder] [--only name]... [--lang en|es|ca]
// [--size phone|laptop|desktop] [--theme light|dark] [--width 1920]`: starts the demo and writes
// a picture of each named screen (test/e2e/screens/*.ts) at phone, laptop and desktop width,
// light and dark. It also fails on a button whose veil under the mouse would look broken. make-change step 9 uses it for the "Before and after" table.
import { existsSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { chromium, type Browser } from "@playwright/test";
import type { Screen } from "../test/e2e/screen.ts";
import { tightPresses } from "./lib/tight-press.ts";
import { locales, plan, schemes, viewports, type ViewportName } from "./lib/capture-plan.ts";

const { values } = parseArgs({
  options: {
    out: { type: "string", default: "captures" },
    only: { type: "string", multiple: true, default: [] },
    lang: { type: "string", default: "en" },
    size: { type: "string" },
    theme: { type: "string" },
    // Another width for the desktop pictures, such as 1920.
    width: { type: "string" },
  },
});
const locale = locales[values.lang as keyof typeof locales] as string | undefined;
if (locale === undefined) {
  console.error(`--lang must be one of: ${Object.keys(locales).join(", ")}`);
  process.exit(2);
}

const scheme = schemes.find((each) => each === values.theme);
const viewport = (Object.keys(viewports) as ViewportName[]).find((each) => each === values.size);
if (values.theme !== scheme || values.size !== viewport) {
  console.error("--size must be phone, laptop or desktop, and --theme light or dark.");
  process.exit(2);
}

const wide = values.width === undefined ? {} : { width: Number(values.width), height: 900 };
if (values.width !== undefined && !Number.isInteger(wide.width)) {
  console.error("--width must be a number of pixels.");
  process.exit(2);
}

const root = resolve(import.meta.dir, "..");
const screens: Screen[] = [];
for (const file of [...new Bun.Glob("test/e2e/screens/*.ts").scanSync({ cwd: root })].sort()) {
  const module = (await import(join(root, file))) as { screens?: readonly Screen[] };
  screens.push(...(module.screens ?? []));
}
const byName = new Map(screens.map((screen) => [screen.name, screen]));
const shots = plan([...byName.keys()], {
  only: values.only,
  ...(viewport === undefined ? {} : { viewport }),
  ...(scheme === undefined ? {} : { scheme }),
});
if (shots.length === 0) {
  console.error(`No screen matches. Known screens: ${[...byName.keys()].join(", ")}`);
  process.exit(2);
}

const free = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: () => new Response("") });
const port = String(free.port);
await free.stop(true);
// The capture owns the demo's home, so it can remove it even after a hard kill (Windows).
const home = join(tmpdir(), `agenthub-demo-capture-${String(process.pid)}-${String(Date.now())}`);
const demo = Bun.spawn([process.execPath, join(root, "test/e2e/serve-demo.ts")], {
  env: { ...process.env, AGENTHUB_DEMO_PORT: port, AGENTHUB_DEMO_DELAY_MS: "0", AGENTHUB_DEMO_HOME: home },
  stdout: "ignore",
  stderr: "inherit",
});
const base = `http://127.0.0.1:${port}`;

// Waits until the demo answers as the demo (fake engine), and fails at once if it exits.
async function waitForDemo(): Promise<void> {
  const exited = demo.exited.then((code) => {
    throw new Error(`The demo stopped with code ${String(code)}.`);
  });
  const ready = (async (): Promise<void> => {
    for (let attempt = 0; attempt < 200; attempt += 1) {
      const ping = await fetch(`${base}/api/system/ping`).then(
        (response) => (response.ok ? (response.json() as Promise<{ fakeEngine?: boolean }>) : null),
        () => null,
      );
      if (ping?.fakeEngine === true) return;
      await Bun.sleep(100);
    }
    throw new Error("The demo did not start.");
  })();
  await Promise.race([ready, exited]);
}

const preinstalled = "/opt/pw-browsers/chromium";
let browser: Browser | null = null;
const tight = new Set<string>();
try {
  await waitForDemo();
  const out = resolve(values.out);
  mkdirSync(out, { recursive: true });
  browser = await chromium.launch({
    // A sandboxed frame in a process of its own, such as an agent's panel, shows at half its width
    // when the scale is emulated.
    args: ["--disable-features=IsolateSandboxedIframes"],
    ...(existsSync(preinstalled) ? { executablePath: preinstalled } : {}),
  });
  for (const shot of shots) {
    const screen = byName.get(shot.screen);
    if (screen === undefined) continue;
    const page = await browser.newPage({
      viewport: { ...viewports[shot.viewport], ...(shot.viewport === "desktop" ? wide : {}) },
      deviceScaleFactor: 2,
      colorScheme: shot.scheme,
      reducedMotion: "reduce",
      locale,
    });
    await page.goto(`${base}${screen.path}`);
    await page.evaluate(() => document.fonts.ready);
    try {
      await screen.prepare?.(page);
    } catch (error) {
      throw new Error(`The screen "${screen.name}" did not open in "${values.lang}".`, { cause: error });
    }
    // The last press left the mouse there, and a button under it looks darker.
    await page.mouse.move(0, 0);
    for (const line of await tightPresses(page)) tight.add(`${screen.name}, ${shot.viewport}: ${line}`);
    const shoot = (): Promise<unknown> =>
      page.screenshot({ path: join(out, shot.file), fullPage: screen.fullPage === true });
    // On a busy machine Chromium itself sometimes cannot take one picture. Any other error counts.
    await shoot().catch(async (error: unknown) => {
      if (!String(error).includes("Unable to capture screenshot")) throw error;
      await Bun.sleep(1_000);
      await shoot();
    });
    await screen.after?.(page);
    await page.close();
    console.log(join(values.out, shot.file));
  }
} finally {
  await browser?.close();
  demo.kill();
  await demo.exited;
  rmSync(home, { recursive: true, force: true });
}
if (tight.size > 0) {
  console.error(`Buttons with no room for the veil under the mouse:\n${[...tight].join("\n")}`);
  process.exit(1);
}
