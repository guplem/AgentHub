// Starts the first-run setup of the demo again, for the specs and the captures.
import type { Page } from "@playwright/test";
import { ready, setEngine } from "./engines-demo.ts";

const at = (page: Page, path: string): string => new URL(path, page.url()).toString();

export async function changeSetup(page: Page, change: object): Promise<void> {
  const answer = await page.request.post(at(page, "/api/setup"), { data: change });
  if (!answer.ok()) throw new Error(`/api/setup answered ${String(answer.status())}`);
}

// As after an install: no progress, and no AI on the computer.
export async function startSetup(page: Page): Promise<void> {
  await page.request.post(at(page, "/api/setup/fake-reset"), { data: { finished: false } });
  await page.request.put(at(page, "/api/engines/default"), { data: { engine: null } });
  for (const engine of ["claude-code", "codex", "antigravity", "pi"])
    await setEngine(page, engine, { installed: false, loggedIn: false });
  await page.request.post(at(page, "/api/remote/fake"), { data: { stage: "missing" } });
  await page.request.post(at(page, "/api/backups/demo"), { data: { scene: "empty" } });
}

// The demo as every other spec expects it.
export async function endSetup(page: Page): Promise<void> {
  await page.request.post(at(page, "/api/setup/fake-reset"), { data: { finished: true } });
  await page.request.put(at(page, "/api/engines/default"), { data: { engine: null } });
  for (const engine of ["claude-code", "codex", "antigravity", "pi"]) await setEngine(page, engine, ready);
  await page.request.post(at(page, "/api/remote/fake"), { data: { stage: "missing" } });
  await page.request.post(at(page, "/api/backups/demo"), { data: { scene: "real" } });
}
