import { expect, type Page } from "@playwright/test";
import type { Screen } from "../screen.ts";

async function scene(page: Page, name: string): Promise<void> {
  const url = `${new URL(page.url()).origin}/api/backups/demo`;
  const answer = await page.request.post(url, { data: { scene: name } });
  expect(answer.ok()).toBe(true);
}

const real = (page: Page): Promise<void> => scene(page, "real");

// Shows a scripted state of the backups.
const shows =
  (name: string, state: string) =>
  async (page: Page): Promise<void> => {
    await scene(page, name);
    await page.reload();
    await expect(page.locator(`.backups-state[data-state="${state}"]`)).toBeVisible();
  };

// Goes through the restore up to the list of agents.
async function restoreList(page: Page): Promise<void> {
  await page.locator(".backups-option").first().click();
  await expect(page.locator(".backups-option .ui-avatar").first()).toBeVisible();
}

async function restoreDays(page: Page): Promise<void> {
  await restoreList(page);
  await page.locator(".backups-option").first().click();
  await expect(page.locator(".backups-option").nth(3)).toBeVisible();
}

const path = "/settings/backups";

export const screens: readonly Screen[] = [
  { name: "backups-safe", path, fullPage: true, prepare: shows("real", "safe") },
  { name: "backups-none", path, fullPage: true, prepare: shows("empty", "no-place"), after: real },
  { name: "backups-copying", path, prepare: shows("copying", "copying"), after: real },
  { name: "backups-offline", path, prepare: shows("offline", "offline"), after: real },
  { name: "backups-full", path, prepare: shows("full", "problem"), after: real },
  { name: "restore-agents", path: `${path}/restore`, fullPage: true, prepare: restoreList },
  { name: "restore-days", path: `${path}/restore`, fullPage: true, prepare: restoreDays },
  {
    name: "restore-where-to",
    path: `${path}/restore`,
    fullPage: true,
    prepare: async (page: Page): Promise<void> => {
      await restoreDays(page);
      await page.locator(".backups-option").nth(1).click();
      await expect(page.locator(".backups-option").nth(1)).toBeVisible();
    },
  },
];
